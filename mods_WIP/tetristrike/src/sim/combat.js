// TetriStriKe — Combat: shooters, bullets, self-shooting, tile damage & flood-fill splitting

import { WEAPONS } from '../data/weapons.js';
import {
  GRID_W,
  GRID_H,
  anchorGridPos,
  buildLocalMap,
  cellKey,
  entityTouchesConstructionZone,
  findConnectedComponents,
  isDirectionBlockedByAdjacent,
  normalizeAngle,
  recenterEntity,
} from './grid.js';

export function addFloatingText(world, x, y, text, color = '#e8f5e9') {
  world.floatingTexts.push({
    x,
    y,
    vy: -2.4,
    text: String(text),
    color,
    life: 0.65,
    maxLife: 0.65,
  });
}

export function addExplosion(world, x, y, color = '#ff6b6b', radius = 1.0) {
  world.explosions.push({
    x,
    y,
    color,
    radius,
    life: 0.28,
    maxLife: 0.28,
  });
}

export function spawnWreckFromTiles(world, tiles, gx, gy, impulseFromX, impulseFromY) {
  if (tiles.length === 0) return null;
  const wreck = {
    id: world.nextEntityId++,
    kind: 'wreck',
    gx,
    gy,
    vx: 0,
    vy: 0,
    immune: false,
    decay: 9.0,
    maxDecay: 9.0,
    tiles: tiles.map((t) => ({ ...t, isCore: false })),
  };
  recenterEntity(wreck);

  // Impulse away from last destroyed tile's explosion
  const dx = wreck.gx - impulseFromX;
  const dy = wreck.gy - impulseFromY;
  const len = Math.hypot(dx, dy) || 1;
  const speed = 3.2 + world.rng() * 1.6;
  wreck.vx = (dx / len) * speed + (world.rng() - 0.5) * 0.8;
  wreck.vy = (dy / len) * speed + (world.rng() - 0.5) * 0.8;
  world.wrecks.push(wreck);
  return wreck;
}

/**
 * Runs 4-way connected-component splitting after one or more tiles are lost.
 * - Player: components without Core detach into Wrecks.
 * - Enemy: components with >=1 shooter stay active enemies; 0 shooters become Wrecks.
 */
export function splitEntityAfterLoss(world, entity, explosionX, explosionY) {
  if (entity.tiles.length === 0) {
    if (entity.kind === 'player') {
      world.status = 'gameover';
    } else if (entity.kind === 'enemy') {
      world.enemies = world.enemies.filter((e) => e !== entity);
    } else if (entity.kind === 'wreck') {
      world.wrecks = world.wrecks.filter((w) => w !== entity);
    }
    return;
  }

  const comps = findConnectedComponents(entity.tiles);

  if (entity.kind === 'player') {
    const coreComp = comps.find((c) => c.some((t) => t.isCore));
    if (!coreComp) {
      world.status = 'gameover';
      entity.tiles = [];
      return;
    }
    entity.tiles = coreComp;
    for (const c of comps) {
      if (c === coreComp) continue;
      spawnWreckFromTiles(world, c, entity.gx, entity.gy, explosionX, explosionY);
    }
    return;
  }

  if (entity.kind === 'enemy') {
    // Replace this enemy with resulting sub-enemies and wrecks
    world.enemies = world.enemies.filter((e) => e !== entity);
    for (const c of comps) {
      const hasShooter = c.some((t) => t.shooter !== null);
      if (hasShooter) {
        const sub = {
          id: world.nextEntityId++,
          kind: 'enemy',
          gx: entity.gx,
          gy: entity.gy,
          moveAccX: 0,
          moveAccY: 0,
          strafeDir: world.rng() < 0.5 ? -1 : 1,
          strafeTimer: 1.0 + world.rng() * 1.5,
          speed: entity.speed || 2.8,
          immune: false, // Severed pieces lose immunity!
          tiles: c,
        };
        recenterEntity(sub);
        world.enemies.push(sub);
      } else {
        spawnWreckFromTiles(world, c, entity.gx, entity.gy, explosionX, explosionY);
      }
    }
    return;
  }

  if (entity.kind === 'wreck') {
    if (comps.length <= 1) return;
    world.wrecks = world.wrecks.filter((w) => w !== entity);
    for (const c of comps) {
      spawnWreckFromTiles(world, c, entity.gx, entity.gy, explosionX, explosionY);
    }
  }
}

/**
 * Deals damage to a single tile, awards universal XP, emits floating damage text,
 * and triggers connected-component splitting if the tile is destroyed.
 */
export function applyTileDamage(world, entity, tile, amount, opts = {}) {
  const dmg = Math.max(1, Math.round(amount));
  const actualDmg = Math.min(tile.hp, dmg);
  tile.hp -= dmg;
  tile.hitFlash = 0.14;

  const { gx, gy } = anchorGridPos(entity);
  const wx = gx + tile.dx + 0.5;
  const wy = gy + tile.dy + 0.5;

  // Universal XP: damage dealt to ANY tile awards XP (including intentional U-shape self-damage!)
  if (opts.awardXp !== false && actualDmg > 0) {
    world.xp += actualDmg;
    world.totalDamageDealt += actualDmg;
  }

  const floatColor = opts.isSelfHit
    ? '#ffd166'
    : tile.isCore
      ? '#ff4d6d'
      : '#f1faee';
  addFloatingText(world, wx, wy - 0.3, dmg, floatColor);

  if (tile.hp <= 0) {
    addExplosion(world, wx, wy, tile.isCore ? '#ffe066' : '#ff6b6b', tile.isCore ? 1.8 : 1.0);
    world.shake = Math.min(0.35, world.shake + (tile.isCore ? 0.25 : 0.07));
    if (tile.isCore) {
      tile.hp = 0;
      world.status = 'gameover';
      world.sfxEvents?.push('gameover');
      return true;
    }
    world.sfxEvents?.push('break');
    entity.tiles = entity.tiles.filter((t) => t !== tile);
    world.tilesDestroyed++;
    if (!opts.deferSplit) {
      splitEntityAfterLoss(world, entity, wx, wy);
    }
    return true;
  }
  if (tile.isCore) {
    world.sfxEvents?.push('coreHit');
  }
  return false;
}

function fireWeaponFromTile(world, entity, tile, angle, weaponId, damage) {
  const w = WEAPONS[weaponId] || WEAPONS.autocannon;
  const { gx, gy } = anchorGridPos(entity);
  const ox = gx + tile.dx + 0.5;
  const oy = gy + tile.dy + 0.5;

  const pellets = w.pellets || 1;
  const spread = w.spreadRad || 0;
  for (let i = 0; i < pellets; i++) {
    const frac = pellets === 1 ? 0 : i / (pellets - 1) - 0.5;
    const a = normalizeAngle(angle + frac * spread);
    const dirX = Math.cos(a);
    const dirY = Math.sin(a);
    const bx = ox + dirX * 0.55;
    const by = oy + dirY * 0.55;
    world.bullets.push({
      id: world.nextBulletId++,
      ownerKind: entity.kind, // 'player' | 'enemy'
      sourceEntityId: entity.id,
      sourceTileId: tile.id,
      x: bx,
      y: by,
      gx: Math.floor(bx),     // Integer LCD cell (single source of truth for hit & LCD render)
      gy: Math.floor(by),
      vx: dirX * w.speed,
      vy: dirY * w.speed,
      angle: a,
      speed: w.speed,
      damage: damage ?? w.baseDamage,
      radius: w.radius,
      pierceLeft: w.pierce || 0,
      homing: w.homing || 0,
      color: entity.kind === 'player' && weaponId === 'core_cannon' ? '#ffe066' : w.color,
      life: 3.5,
      hitTiles: new Set(),
    });
  }
}

export function updateShooters(world, dt) {
  // 1. Player Core auto-cannon (targets nearest enemy)
  const player = world.player;
  const core = player.tiles.find((t) => t.isCore);
  if (core) {
    player.coreCooldown -= dt;
    if (player.coreCooldown <= 0 && world.enemies.length > 0) {
      const { gx: pgx, gy: pgy } = anchorGridPos(player);
      let nearest = null;
      let bestDist = Infinity;
      for (const e of world.enemies) {
        // Don't shoot enemies we are actively magnetically pulling into our Construction Zone!
        if (!e.immune && entityTouchesConstructionZone(player, e)) continue;
        const { gx: egx, gy: egy } = anchorGridPos(e);
        const d = Math.hypot(egx - pgx, egy - pgy);
        if (d < bestDist) {
          bestDist = d;
          nearest = { x: egx + 0.5, y: egy + 0.5 };
        }
      }
      if (nearest) {
        const angle = Math.atan2(nearest.y - (pgy + 0.5), nearest.x - (pgx + 0.5));
        fireWeaponFromTile(world, player, core, angle, 'core_cannon', WEAPONS.core_cannon.baseDamage);
        world.sfxEvents?.push('shoot');
        player.coreCooldown = WEAPONS.core_cannon.interval;
      }
    }
  }

  // 2. Player attached shooter tiles
  const playerLocal = buildLocalMap(player.tiles);
  for (const tile of player.tiles) {
    if (!tile.shooter) continue;
    tile.shooter.cooldown -= dt;
    if (tile.shooter.cooldown <= 0) {
      if (!isDirectionBlockedByAdjacent(playerLocal, tile.dx, tile.dy, tile.shooter.angle)) {
        fireWeaponFromTile(world, player, tile, tile.shooter.angle, tile.shooter.weaponId, tile.shooter.damage);
      }
      const w = WEAPONS[tile.shooter.weaponId] || WEAPONS.autocannon;
      tile.shooter.cooldown = w.interval;
    }
  }

  // 3. Enemy shooter tiles (jammed / silent whenever any tile is inside the Construction Zone!)
  for (const enemy of world.enemies) {
    if (!enemy.immune && entityTouchesConstructionZone(player, enemy)) {
      continue;
    }
    const enemyLocal = buildLocalMap(enemy.tiles);
    for (const tile of enemy.tiles) {
      if (!tile.shooter) continue;
      tile.shooter.cooldown -= dt;
      if (tile.shooter.cooldown <= 0) {
        if (!isDirectionBlockedByAdjacent(enemyLocal, tile.dx, tile.dy, tile.shooter.angle)) {
          fireWeaponFromTile(world, enemy, tile, tile.shooter.angle, tile.shooter.weaponId, tile.shooter.damage);
        }
        const w = WEAPONS[tile.shooter.weaponId] || WEAPONS.autocannon;
        tile.shooter.cooldown = w.interval * 1.25; // Slight enemy cadence breathability
      }
    }
  }
}

function findHomingTarget(world, bullet) {
  if (bullet.ownerKind === 'player') {
    let best = null;
    let bestD = 16;
    for (const e of world.enemies) {
      const { gx, gy } = anchorGridPos(e);
      const d = Math.hypot(gx + 0.5 - bullet.x, gy + 0.5 - bullet.y);
      if (d < bestD) {
        bestD = d;
        best = { x: gx + 0.5, y: gy + 0.5 };
      }
    }
    return best;
  } else {
    const { gx, gy } = anchorGridPos(world.player);
    return { x: gx + 0.5, y: gy + 0.5 };
  }
}

export function updateBullets(world, dt) {
  // Build spatial lookup of all living tiles (array per cell so overlapping entities never mask each other)
  const gridLookup = new Map();
  const registerEntity = (entity) => {
    const { gx, gy } = anchorGridPos(entity);
    for (const tile of entity.tiles) {
      const key = cellKey(gx + tile.dx, gy + tile.dy);
      let bucket = gridLookup.get(key);
      if (!bucket) {
        bucket = [];
        gridLookup.set(key, bucket);
      }
      bucket.push({ entity, tile });
    }
  };
  registerEntity(world.player);
  for (const e of world.enemies) registerEntity(e);
  for (const w of world.wrecks) registerEntity(w);

  // Defer connected-component splitting until all bullets in this tick finish
  // so multi-bullet same-tick kills never reference stale/replaced entities.
  const entitiesToSplit = new Map();

  const surviving = [];
  for (const b of world.bullets) {
    b.life -= dt;
    if (b.life <= 0) continue;

    // Optional homing steering
    if (b.homing > 0) {
      const target = findHomingTarget(world, b);
      if (target) {
        const desired = Math.atan2(target.y - b.y, target.x - b.x);
        let diff = normalizeAngle(desired - b.angle);
        const maxTurn = b.homing * dt;
        if (diff > maxTurn) diff = maxTurn;
        if (diff < -maxTurn) diff = -maxTurn;
        b.angle = normalizeAngle(b.angle + diff);
        b.vx = Math.cos(b.angle) * b.speed;
        b.vy = Math.sin(b.angle) * b.speed;
      }
    }

    // Sub-step high-speed bullets (like railgun) so they never tunnel through a 1-cell tile
    const dist = Math.hypot(b.vx * dt, b.vy * dt);
    const steps = Math.max(1, Math.ceil(dist / 0.4));
    const stepDt = dt / steps;
    let alive = true;

    for (let s = 0; s < steps && alive; s++) {
      b.x += b.vx * stepDt;
      b.y += b.vy * stepDt;

      if (b.x < -1 || b.x > GRID_W + 1 || b.y < -1 || b.y > GRID_H + 1) {
        alive = false;
        break;
      }

      const cx = Math.floor(b.x);
      const cy = Math.floor(b.y);
      b.gx = cx;
      b.gy = cy;
      const key = cellKey(cx, cy);
      const bucket = gridLookup.get(key);
      if (!bucket || bucket.length === 0) continue;

      for (let bi = 0; bi < bucket.length && alive; bi++) {
        const { entity, tile } = bucket[bi];
        if (tile.hp <= 0) continue;
        // Never hit the exact tile that fired this bullet, or a tile already pierced
        if (tile.id === b.sourceTileId || b.hitTiles.has(tile.id)) continue;

        // Enemy bullets don't damage enemies (they hit player & wrecks)
        if (b.ownerKind === 'enemy' && entity.kind === 'enemy') continue;

        // Player bullets hit enemies, wrecks, AND non-source tiles of player's own ship (U-shape self-shooting!)
        const isSelfHit = b.ownerKind === 'player' && entity.kind === 'player';
        if (isSelfHit && tile.isCore) continue;

        b.hitTiles.add(tile.id);
        const destroyed = applyTileDamage(world, entity, tile, b.damage, {
          isSelfHit,
          awardXp: b.ownerKind === 'player',
          deferSplit: true,
        });
        if (destroyed) {
          bucket.splice(bi, 1);
          bi--;
          if (world.status === 'playing') {
            entitiesToSplit.set(entity, { x: cx + 0.5, y: cy + 0.5 });
          }
        }

        if (b.pierceLeft > 0) {
          b.pierceLeft--;
        } else {
          alive = false;
        }
      }
    }

    if (alive) surviving.push(b);
  }
  world.bullets = surviving;

  // Execute deferred connected-component splits once per affected entity
  if (world.status === 'playing') {
    for (const [entity, pos] of entitiesToSplit.entries()) {
      splitEntityAfterLoss(world, entity, pos.x, pos.y);
    }
  }
}
