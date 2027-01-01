// TetriStriKe — Enemy spawner, arcade movement AI, enemy-enemy merging & wreck physics

import { pickShapeForWave } from '../data/shapes.js';
import { rollWeapon } from '../data/weapons.js';
import {
  GRID_W,
  GRID_H,
  anchorGridPos,
  areEntitiesTouching,
  buildLocalMap,
  entityTouchesConstructionZone,
  getEntityBounds,
  pickValidDownwardAngle,
  recenterEntity,
  wallKickDelta,
} from './grid.js';
import { mergeEntities } from './capture.js';
import { addExplosion } from './combat.js';

export function spawnEnemy(world, opts = {}) {
  const wave = opts.wave ?? world.wave;
  const shape = opts.shape ?? pickShapeForWave(wave, world.rng);
  const baseHp = opts.hp ?? Math.round((16 + wave * 6) * (0.85 + world.rng() * 0.45));

  const tiles = shape.cells.map(([dx, dy]) => ({
    id: world.nextTileId++,
    dx,
    dy,
    hp: baseHp,
    maxHp: baseHp,
    isCore: false,
    shooter: null,
    hitFlash: 0,
  }));

  const localMap = buildLocalMap(tiles);
  const shooterCount = opts.shooterCount ?? (tiles.length >= 4 && world.rng() < 0.42 ? 2 : 1);

  // Pick tiles that have a valid downward firing angle
  const candidates = [...tiles];
  let assigned = 0;
  while (candidates.length > 0 && assigned < shooterCount) {
    const idx = Math.floor(world.rng() * candidates.length);
    const tile = candidates.splice(idx, 1)[0];
    const angle = pickValidDownwardAngle(localMap, tile.dx, tile.dy, world.rng);
    if (angle !== null) {
      const w = rollWeapon(world.rng);
      const dmg = Math.max(4, Math.round(w.baseDamage * (0.8 + world.rng() * 0.45 + wave * 0.06)));
      tile.shooter = {
        weaponId: w.id,
        angle,
        damage: dmg,
        cooldown: 0.4 + world.rng() * w.interval,
      };
      assigned++;
    }
  }

  // Fallback: guarantee at least 1 shooter on the lowest tile
  if (assigned === 0) {
    const lowest = tiles.reduce((a, b) => (b.dy > a.dy ? b : a), tiles[0]);
    const w = rollWeapon(world.rng);
    lowest.shooter = {
      weaponId: w.id,
      angle: Math.PI / 2,
      damage: w.baseDamage,
      cooldown: 0.6,
    };
  }

  const spawnX = opts.gx ?? (3 + Math.floor(world.rng() * (GRID_W - 6)));
  const spawnY = opts.gy ?? 2;

  const enemy = {
    id: world.nextEntityId++,
    kind: 'enemy',
    gx: spawnX,
    gy: spawnY,
    moveAccX: 0,
    moveAccY: 0,
    strafeDir: world.rng() < 0.5 ? -1 : 1,
    strafeTimer: 1.8 + world.rng() * 2.2,
    speed: 1.1 + Math.min(2.1, (wave - 1) * 0.22),
    immune: Boolean(opts.immune),
    tiles,
  };
  recenterEntity(enemy);
  const { kx, ky } = wallKickDelta(enemy.gx, enemy.gy, enemy.tiles);
  enemy.gx += kx;
  enemy.gy += ky;

  world.enemies.push(enemy);
  return enemy;
}

export function updateEnemiesAndWrecks(world, dt) {
  // 1. Wave spawner (gentle opening pace, ramps steadily with wave)
  world.waveTimer += dt;
  world.wave = 1 + Math.floor(world.waveTimer / 28);

  world.spawnTimer -= dt;
  const maxEnemies = Math.min(10, 3 + world.wave);
  if (world.spawnTimer <= 0 && world.enemies.length < maxEnemies) {
    spawnEnemy(world);
    world.spawnTimer = Math.max(1.8, 4.4 - (world.wave - 1) * 0.25);
  }

  // 2. Enemy arcade movement (skip magnetized enemies — tractor pull owns their motion)
  const { gx: pgx, gy: pgy } = anchorGridPos(world.player);
  for (const e of world.enemies) {
    if (!e.immune && entityTouchesConstructionZone(world.player, e)) {
      continue;
    }
    e.strafeTimer -= dt;
    if (e.strafeTimer <= 0) {
      // Bias strafe toward player X
      if (Math.abs(pgx - e.gx) > 3) {
        e.strafeDir = pgx > e.gx ? 1 : -1;
      } else {
        e.strafeDir = -e.strafeDir;
      }
      e.strafeTimer = 1.0 + world.rng() * 1.4;
    }

    const desiredY = Math.max(5, Math.min(GRID_H - 12, pgy - 8));
    let vy = 0;
    if (e.gy < desiredY - 1) vy = e.speed * 0.72;
    else if (e.gy > desiredY + 4) vy = -e.speed * 0.35;
    else vy = e.speed * 0.18;

    const vx = e.strafeDir * e.speed * 0.85;
    e.moveAccX += vx * dt;
    e.moveAccY += vy * dt;

    while (e.moveAccX >= 1) {
      e.gx += 1;
      e.moveAccX -= 1;
    }
    while (e.moveAccX <= -1) {
      e.gx -= 1;
      e.moveAccX += 1;
    }
    while (e.moveAccY >= 1) {
      e.gy += 1;
      e.moveAccY -= 1;
    }
    while (e.moveAccY <= -1) {
      e.gy -= 1;
      e.moveAccY += 1;
    }

    // Clamp to arena bounds & bounce strafeDir at walls
    const bounds = getEntityBounds(e);
    if (bounds.minX < 0) {
      e.gx -= bounds.minX;
      e.strafeDir = 1;
    } else if (bounds.maxX >= GRID_W) {
      e.gx -= bounds.maxX - (GRID_W - 1);
      e.strafeDir = -1;
    }
    if (bounds.minY < 0) e.gy -= bounds.minY;
    else if (bounds.maxY >= GRID_H) e.gy -= bounds.maxY - (GRID_H - 1);
  }

  // 3. Wreck drift, wall bounce & decay self-destruct
  const liveWrecks = [];
  for (const w of world.wrecks) {
    w.decay -= dt;
    if (w.decay <= 0) {
      addExplosion(world, w.gx + 0.5, w.gy + 0.5, '#90be6d', 0.8);
      continue;
    }
    w.gx += w.vx * dt;
    w.gy += w.vy * dt;
    // Slight damping
    w.vx *= Math.pow(0.92, dt);
    w.vy *= Math.pow(0.92, dt);

    const bounds = getEntityBounds(w);
    if (bounds.minX < 0) {
      w.gx -= bounds.minX;
      w.vx = Math.abs(w.vx);
    } else if (bounds.maxX >= GRID_W) {
      w.gx -= bounds.maxX - (GRID_W - 1);
      w.vx = -Math.abs(w.vx);
    }
    if (bounds.minY < 0) {
      w.gy -= bounds.minY;
      w.vy = Math.abs(w.vy);
    } else if (bounds.maxY >= GRID_H) {
      w.gy -= bounds.maxY - (GRID_H - 1);
      w.vy = -Math.abs(w.vy);
    }
    liveWrecks.push(w);
  }
  world.wrecks = liveWrecks;

  // 4. Enemy-on-Enemy & Enemy-on-Wreck orthogonal merging
  const removedEnemies = new Set();
  for (let i = 0; i < world.enemies.length; i++) {
    const a = world.enemies[i];
    if (removedEnemies.has(a)) continue;
    for (let j = i + 1; j < world.enemies.length; j++) {
      const b = world.enemies[j];
      if (removedEnemies.has(b)) continue;
      if (a.immune || b.immune) continue;
      if (areEntitiesTouching(a, b)) {
        mergeEntities(a, b);
        removedEnemies.add(b);
      }
    }
  }
  if (removedEnemies.size > 0) {
    world.enemies = world.enemies.filter((e) => !removedEnemies.has(e));
  }

  const removedWrecks = new Set();
  for (const e of world.enemies) {
    if (e.immune) continue;
    for (const w of world.wrecks) {
      if (removedWrecks.has(w)) continue;
      if (areEntitiesTouching(e, w)) {
        mergeEntities(e, w);
        removedWrecks.add(w);
      }
    }
  }
  if (removedWrecks.size > 0) {
    world.wrecks = world.wrecks.filter((w) => !removedWrecks.has(w));
  }
}
