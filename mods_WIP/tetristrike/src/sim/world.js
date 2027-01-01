// TetriStriKe — Single owner of simulation state & deterministic tick order

import { GRID_W, GRID_H, getEntityBounds } from './grid.js';
import {
  applyMagneticPull,
  performRotateInZone,
  performTouchCapture,
  resolvePlayerOverlaps,
} from './capture.js';
import { updateBullets, updateShooters } from './combat.js';
import { spawnEnemy, updateEnemiesAndWrecks } from './ai.js';

export const VERSION = '0.4.0';

function createSeededRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function createWorld(opts = {}) {
  const rng = opts.seed !== undefined ? createSeededRng(opts.seed) : Math.random;
  const world = {
    version: VERSION,
    status: 'playing', // 'playing' | 'paused' | 'gameover'
    time: 0,
    wave: 1,
    waveTimer: 0,
    spawnTimer: 1.0,
    rng,
    nextEntityId: 1,
    nextTileId: 1,
    nextBulletId: 1,

    // Progression & Skill Cooldown state (no energy gauge; skill controlled by CD)
    skillCooldown: 0,
    skillMaxCooldown: 8.0,
    xp: 0,
    level: 1,
    totalDamageDealt: 0,
    tilesDestroyed: 0,
    tilesCaptured: 0,

    // Visual-feedback timers driven by sim
    rotatePulse: 0,
    shake: 0,
    prevRotatePressed: false,
    prevSkillPressed: false,

    player: null,
    enemies: [],
    wrecks: [],
    bullets: [],
    floatingTexts: [],
    explosions: [],
    sfxEvents: [],
  };

  world.player = {
    id: world.nextEntityId++,
    kind: 'player',
    gx: Math.floor(GRID_W / 2),
    gy: GRID_H - 9,
    moveAccX: 0,
    moveAccY: 0,
    speed: 9.5, // grid cells/sec (measured retro LCD pace)
    constructRadius: 3,
    coreCooldown: 0.3,
    tiles: [
      {
        id: world.nextTileId++,
        dx: 0,
        dy: 0,
        hp: 100,
        maxHp: 100,
        isCore: true,
        shooter: null,
        hitFlash: 0,
      },
    ],
  };

  if (!opts.empty) {
    spawnEnemy(world, { gx: 8, gy: 4 });
    spawnEnemy(world, { gx: 20, gy: 6 });
  }

  return world;
}

function updatePlayerMovement(world, input, dt) {
  const p = world.player;
  let mx = input.moveX || 0;
  let my = input.moveY || 0;
  const mag = Math.hypot(mx, my);
  if (mag > 1) {
    mx /= mag;
    my /= mag;
  }

  p.moveAccX += mx * p.speed * dt;
  p.moveAccY += my * p.speed * dt;

  // Snap integer grid step when accumulator crosses +/- 0.5 for crisp LCD feel + smooth interpolation
  while (p.moveAccX >= 0.5) {
    p.gx += 1;
    p.moveAccX -= 1;
  }
  while (p.moveAccX <= -0.5) {
    p.gx -= 1;
    p.moveAccX += 1;
  }
  while (p.moveAccY >= 0.5) {
    p.gy += 1;
    p.moveAccY -= 1;
  }
  while (p.moveAccY <= -0.5) {
    p.gy -= 1;
    p.moveAccY += 1;
  }

  // Keep entire player ship inside arena bounds
  const b = getEntityBounds(p);
  if (b.minX < 0) {
    p.gx -= b.minX;
    p.moveAccX = Math.max(0, p.moveAccX);
  } else if (b.maxX >= GRID_W) {
    p.gx -= b.maxX - (GRID_W - 1);
    p.moveAccX = Math.min(0, p.moveAccX);
  }
  if (b.minY < 0) {
    p.gy -= b.minY;
    p.moveAccY = Math.max(0, p.moveAccY);
  } else if (b.maxY >= GRID_H) {
    p.gy -= b.maxY - (GRID_H - 1);
    p.moveAccY = Math.min(0, p.moveAccY);
  }
}

function updateCosmeticTimers(world, dt) {
  if (world.rotatePulse > 0) world.rotatePulse = Math.max(0, world.rotatePulse - dt);
  if (world.shake > 0) world.shake = Math.max(0, world.shake - dt * 1.8);

  const decayFlash = (entity) => {
    for (const t of entity.tiles) {
      if (t.hitFlash > 0) t.hitFlash = Math.max(0, t.hitFlash - dt);
    }
  };
  decayFlash(world.player);
  for (const e of world.enemies) decayFlash(e);
  for (const w of world.wrecks) decayFlash(w);

  world.floatingTexts = world.floatingTexts.filter((ft) => {
    ft.life -= dt;
    ft.y += ft.vy * dt;
    return ft.life > 0;
  });

  world.explosions = world.explosions.filter((ex) => {
    ex.life -= dt;
    return ex.life > 0;
  });
}

export function stepWorld(world, input = {}, dt = 1 / 60) {
  if (world.status !== 'playing') return;

  const clampedDt = Math.min(dt, 0.05);
  world.time += clampedDt;

  // 1. Player movement
  updatePlayerMovement(world, input, clampedDt);

  // 2. Rotate action (rising edge, free — no energy cost)
  const rotateEdge = Boolean(input.rotatePressed) && !world.prevRotatePressed;
  world.prevRotatePressed = Boolean(input.rotatePressed);
  if (rotateEdge) {
    performRotateInZone(world);
    if (world.status !== 'playing') return;
  }

  // 3. Skill cooldown tick (controlled purely by CD)
  if (world.skillCooldown > 0) {
    world.skillCooldown = Math.max(0, world.skillCooldown - clampedDt);
  }
  const skillEdge = Boolean(input.skillPressed) && !world.prevSkillPressed;
  world.prevSkillPressed = Boolean(input.skillPressed);
  if (skillEdge && world.skillCooldown <= 0) {
    // Phase 2 skills plug in here; cooldown foundation ready
  }

  // 4. Magnetic tractor pull inside Construction Zone + auto Touch-to-Capture BEFORE overlap clash
  applyMagneticPull(world, clampedDt);
  performTouchCapture(world);

  // 5. Resolve any direct player-enemy/wreck cell overlaps via mutual HP clash
  resolvePlayerOverlaps(world);
  if (world.status !== 'playing') return;

  // 6. Enemy spawner, AI movement, enemy-enemy merge & wreck physics
  updateEnemiesAndWrecks(world, clampedDt);

  // Auto-capture if an enemy/wreck stepped adjacent to player inside Construction Zone
  performTouchCapture(world);

  // Resolve any movement-induced overlaps after AI step
  resolvePlayerOverlaps(world);
  if (world.status !== 'playing') return;

  // 7. Shooters firing
  updateShooters(world, clampedDt);

  // 8. Bullets movement & collision
  updateBullets(world, clampedDt);

  // 9. Cosmetic timers
  updateCosmeticTimers(world, clampedDt);
}
