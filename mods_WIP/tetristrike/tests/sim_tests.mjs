// TetriStriKe — Headless Simulation Unit Tests (Node.js)

import assert from 'node:assert/strict';
import { createWorld, stepWorld } from '../src/sim/world.js';
import {
  GRID_W,
  GRID_H,
  buildLocalMap,
  findConnectedComponents,
  isDirectionBlockedByAdjacent,
  isInsideConstructionZone,
  pickValidDownwardAngle,
  rotateTilesCW,
} from '../src/sim/grid.js';
import { performRotateInZone, performTouchCapture } from '../src/sim/capture.js';
import { applyTileDamage, updateBullets, updateShooters } from '../src/sim/combat.js';
import { spawnEnemy } from '../src/sim/ai.js';
import { computeLayout } from '../src/render/hud_renderer.js';

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`  PASS  ${name}`);
}

console.log('Running TetriStriKe Phase 1 headless simulation tests...');

test('1. Adjacent-tile blocking gives ~235 deg open cone on 2x2 corner', () => {
  // 2x2 block: top-left at (0,0) has Right (1,0) and Down (0,1)
  const tiles = [
    { dx: 0, dy: 0 },
    { dx: 1, dy: 0 },
    { dx: 0, dy: 1 },
    { dx: 1, dy: 1 },
  ];
  const map = buildLocalMap(tiles);
  // Down (+PI/2), Right (0), and Diagonal (+PI/4) MUST be blocked
  assert.equal(isDirectionBlockedByAdjacent(map, 0, 0, 0), true);
  assert.equal(isDirectionBlockedByAdjacent(map, 0, 0, Math.PI / 4), true);
  assert.equal(isDirectionBlockedByAdjacent(map, 0, 0, Math.PI / 2), true);
  // Up (-PI/2), Left (PI), and Up-Left (-3PI/4) MUST be open
  assert.equal(isDirectionBlockedByAdjacent(map, 0, 0, -Math.PI / 2), false);
  assert.equal(isDirectionBlockedByAdjacent(map, 0, 0, Math.PI), false);
  assert.equal(isDirectionBlockedByAdjacent(map, 0, 0, (-3 * Math.PI) / 4), false);

  // Measure open degrees across 360 samples
  let open = 0;
  for (let d = 0; d < 360; d++) {
    const rad = (d * Math.PI) / 180;
    if (!isDirectionBlockedByAdjacent(map, 0, 0, rad)) open++;
  }
  assert.ok(open >= 230 && open <= 240, `Expected ~235 deg open, got ${open}`);
});

test('2. Enemy spawn downward angles are always in lower hemisphere & unblocked', () => {
  const world = createWorld({ seed: 42, empty: true });
  for (let i = 0; i < 40; i++) {
    const e = spawnEnemy(world, { gx: 14, gy: 10 });
    const map = buildLocalMap(e.tiles);
    const shooters = e.tiles.filter((t) => t.shooter !== null);
    assert.ok(shooters.length >= 1, 'Enemy must have >= 1 shooter');
    for (const s of shooters) {
      assert.ok(s.shooter.angle > 0 && s.shooter.angle < Math.PI, `Angle ${s.shooter.angle} not downward`);
      assert.equal(
        isDirectionBlockedByAdjacent(map, s.dx, s.dy, s.shooter.angle),
        false,
        'Spawned shooter angle should not be blocked by adjacent tile'
      );
    }
  }
});

test('3. 90 deg CW rotation rotates both tile coords and shooter angle', () => {
  const tiles = [
    { id: 1, dx: 0, dy: 0, hp: 20, maxHp: 20, shooter: { weaponId: 'autocannon', angle: Math.PI / 2, damage: 10, cooldown: 0 } },
    { id: 2, dx: 1, dy: 0, hp: 20, maxHp: 20, shooter: null },
  ];
  const r1 = rotateTilesCW(tiles);
  // Down (+PI/2) rotated 90 CW -> Left (PI)
  assert.ok(Math.abs(Math.abs(r1[0].shooter.angle) - Math.PI) < 1e-6);
  const r2 = rotateTilesCW(r1);
  // Left (PI) rotated 90 CW -> Up (-PI/2)
  assert.ok(Math.abs(r2[0].shooter.angle - -Math.PI / 2) < 1e-6);
});

test('4. Rotation enemy-enemy overlap merges and reinforces HP', () => {
  const world = createWorld({ seed: 1, empty: true });
  world.player.gx = 14;
  world.player.gy = 20;

  // Two horizontal bars inside Construction Zone that overlap when rotated
  const e1 = {
    id: world.nextEntityId++,
    kind: 'enemy',
    gx: 13,
    gy: 18,
    moveAccX: 0,
    moveAccY: 0,
    immune: false,
    tiles: [
      { id: world.nextTileId++, dx: 0, dy: 0, hp: 30, maxHp: 30, shooter: { weaponId: 'autocannon', angle: Math.PI / 2, damage: 10, cooldown: 1 } },
      { id: world.nextTileId++, dx: 1, dy: 0, hp: 30, maxHp: 30, shooter: null },
    ],
  };
  const e2 = {
    id: world.nextEntityId++,
    kind: 'enemy',
    gx: 13,
    gy: 19,
    moveAccX: 0,
    moveAccY: 0,
    immune: false,
    tiles: [
      { id: world.nextTileId++, dx: 0, dy: 0, hp: 40, maxHp: 40, shooter: null },
      { id: world.nextTileId++, dx: 1, dy: 0, hp: 40, maxHp: 40, shooter: { weaponId: 'railgun', angle: Math.PI / 2, damage: 20, cooldown: 1 } },
    ],
  };
  world.enemies.push(e1, e2);

  const rotated = performRotateInZone(world);
  assert.equal(rotated, true);
  assert.equal(world.enemies.length, 1, 'Overlapping enemies should merge into 1');
  const maxTileHp = Math.max(...world.enemies[0].tiles.map((t) => t.hp));
  assert.ok(maxTileHp >= 70, `Expected reinforced HP >= 70, got ${maxTileHp}`);
});

test('5. Rotation enemy-player overlap causes mutual HP clash', () => {
  const world = createWorld({ seed: 2, empty: true });
  world.player.gx = 14;
  world.player.gy = 20;
  // Give player an armor tile at (15, 20) with 50 HP
  world.player.tiles.push({
    id: world.nextTileId++,
    dx: 1,
    dy: 0,
    hp: 50,
    maxHp: 50,
    isCore: false,
    shooter: null,
    hitFlash: 0,
  });

  // Place a vertical 2-tile enemy at (15, 19) and (15, 18); rotating 90 CW puts tiles at (15,19) and (16,19)...
  // Easier: place enemy at (15, 19) with tiles (0,-1), (0,0), (0,1) -> wait, place horizontal bar at (15, 21) with (0,0) and (1,0) so rotation swings onto (15,20)!
  const enemy = {
    id: world.nextEntityId++,
    kind: 'enemy',
    gx: 15,
    gy: 20,
    moveAccX: 0,
    moveAccY: 0,
    immune: false,
    tiles: [
      { id: world.nextTileId++, dx: 0, dy: -1, hp: 30, maxHp: 30, shooter: { weaponId: 'autocannon', angle: Math.PI / 2, damage: 10, cooldown: 1 } },
      { id: world.nextTileId++, dx: 0, dy: 0, hp: 30, maxHp: 30, shooter: null },
      { id: world.nextTileId++, dx: 0, dy: 1, hp: 30, maxHp: 30, shooter: null },
    ],
  };
  world.enemies.push(enemy);
  // Rotate spins (0,0) right onto (15,20) where player tile has 50 HP vs enemy tile 30 HP
  performRotateInZone(world);
  const armor = world.player.tiles.find((t) => t.dx === 1 && t.dy === 0);
  assert.ok(armor, 'Stronger player tile (50 HP vs 30 HP) should survive clash');
  assert.equal(armor.hp, 20, 'Player tile HP should be 50 - 30 = 20');
  assert.ok(world.xp >= 60, `Clash should award XP for damage dealt, got ${world.xp}`);
});

test('6. Touch-to-Capture welds tiles inside Construction Zone & shears overhang as wreck', () => {
  const world = createWorld({ seed: 3, empty: true });
  world.player.gx = 14;
  world.player.gy = 20;
  world.player.constructRadius = 3; // Zone X: [11..17]

  // Place a 4-tile horizontal enemy touching player at (15,20)..(18,20): (18,20) is OUTSIDE radius 3!
  world.enemies.push({
    id: world.nextEntityId++,
    kind: 'enemy',
    gx: 15,
    gy: 20,
    moveAccX: 0,
    moveAccY: 0,
    immune: false,
    tiles: [
      { id: world.nextTileId++, dx: 0, dy: 0, hp: 25, maxHp: 25, shooter: { weaponId: 'autocannon', angle: -Math.PI / 2, damage: 10, cooldown: 0 } },
      { id: world.nextTileId++, dx: 1, dy: 0, hp: 25, maxHp: 25, shooter: null },
      { id: world.nextTileId++, dx: 2, dy: 0, hp: 25, maxHp: 25, shooter: null },
      { id: world.nextTileId++, dx: 3, dy: 0, hp: 25, maxHp: 25, shooter: null }, // wx = 18 (overhang!)
    ],
  });

  const captured = performTouchCapture(world);
  assert.equal(captured, true);
  assert.equal(world.enemies.length, 0);
  // Player should have Core + 3 inside tiles = 4 tiles
  assert.equal(world.player.tiles.length, 4);
  // Every player tile must be inside Construction Zone
  for (const t of world.player.tiles) {
    assert.equal(isInsideConstructionZone(world.player, world.player.gx + t.dx, world.player.gy + t.dy), true);
  }
  // Overhanging tile should be sheared off as a Wreck
  assert.equal(world.wrecks.length, 1);
  assert.equal(world.wrecks[0].tiles.length, 1);
});

test('7. Connected-component split creates independent enemy + drifting wreck', () => {
  const world = createWorld({ seed: 4, empty: true });
  const enemy = {
    id: world.nextEntityId++,
    kind: 'enemy',
    gx: 14,
    gy: 10,
    moveAccX: 0,
    moveAccY: 0,
    immune: false,
    tiles: [
      { id: world.nextTileId++, dx: -1, dy: 0, hp: 20, maxHp: 20, shooter: { weaponId: 'autocannon', angle: Math.PI / 2, damage: 10, cooldown: 1 } },
      { id: world.nextTileId++, dx: 0, dy: 0, hp: 10, maxHp: 10, shooter: null }, // bridge
      { id: world.nextTileId++, dx: 1, dy: 0, hp: 20, maxHp: 20, shooter: null },  // armor only
    ],
  };
  world.enemies.push(enemy);

  // Destroy the middle bridge tile
  applyTileDamage(world, enemy, enemy.tiles[1], 15);
  assert.equal(world.enemies.length, 1, 'Left piece with shooter remains active enemy');
  assert.equal(world.enemies[0].tiles.length, 1);
  assert.equal(world.wrecks.length, 1, 'Right piece without shooter becomes drifting wreck');
  assert.equal(world.wrecks[0].tiles.length, 1);
});

test('8. U-shape self-shooting damages own opposite arm and awards XP (intentional feature!)', () => {
  const world = createWorld({ seed: 5, empty: true });
  world.player.gx = 14;
  world.player.gy = 20;
  // Build U-shape: Core (0,0), bottom (1,0), (2,0), left arm (0,-1) shooting RIGHT (0 rad), right arm (2,-1) target
  const shooterTile = {
    id: world.nextTileId++,
    dx: 0,
    dy: -1,
    hp: 40,
    maxHp: 40,
    isCore: false,
    shooter: { weaponId: 'autocannon', angle: 0, damage: 10, cooldown: 0 },
    hitFlash: 0,
  };
  const targetArm = {
    id: world.nextTileId++,
    dx: 2,
    dy: -1,
    hp: 40,
    maxHp: 40,
    isCore: false,
    shooter: null,
    hitFlash: 0,
  };
  world.player.tiles.push(
    { id: world.nextTileId++, dx: 1, dy: 0, hp: 40, maxHp: 40, isCore: false, shooter: null, hitFlash: 0 },
    { id: world.nextTileId++, dx: 2, dy: 0, hp: 40, maxHp: 40, isCore: false, shooter: null, hitFlash: 0 },
    shooterTile,
    targetArm
  );

  // Step 0.3 seconds so bullet crosses the 1-cell gap and hits targetArm
  for (let i = 0; i < 20; i++) {
    updateShooters(world, 1 / 60);
    updateBullets(world, 1 / 60);
  }

  assert.ok(targetArm.hp < 40, `Expected U-shape self-hit to reduce right arm HP, got ${targetArm.hp}`);
  assert.ok(world.xp > 0, `Expected self-hit to award universal XP, got ${world.xp}`);
});

test('9. 10-second headless soak test runs cleanly without NaN or out-of-bounds', () => {
  const world = createWorld({ seed: 99 });
  for (let i = 0; i < 600; i++) {
    const input = {
      moveX: Math.sin(i * 0.05),
      moveY: Math.cos(i * 0.03) * 0.4,
      rotatePressed: i % 90 === 0,
      skillPressed: i % 180 === 0,
    };
    stepWorld(world, input, 1 / 60);
    if (world.status === 'gameover') break;
  }
  assert.ok(!Number.isNaN(world.player.gx) && !Number.isNaN(world.player.gy));
  assert.ok(world.player.gx >= 0 && world.player.gx < GRID_W);
  assert.ok(world.player.gy >= 0 && world.player.gy < GRID_H);
});

test('10. Same-tick multi-bullet kills never duplicate enemies or leave dead tiles', () => {
  const world = createWorld({ seed: 10, empty: true });
  const enemy = {
    id: world.nextEntityId++,
    kind: 'enemy',
    gx: 10,
    gy: 10,
    moveAccX: 0,
    moveAccY: 0,
    immune: false,
    tiles: [
      { id: world.nextTileId++, dx: 0, dy: 0, hp: 5, maxHp: 5, shooter: null, hitFlash: 0 },
      { id: world.nextTileId++, dx: 1, dy: 0, hp: 5, maxHp: 5, shooter: null, hitFlash: 0 },
      { id: world.nextTileId++, dx: 2, dy: 0, hp: 50, maxHp: 50, shooter: { weaponId: 'autocannon', angle: Math.PI / 2, damage: 10, cooldown: 1 }, hitFlash: 0 },
    ],
  };
  world.enemies.push(enemy);
  // Two player bullets hitting (10,10) and (11,10) in the same tick
  world.bullets.push(
    { id: 1, ownerKind: 'player', sourceEntityId: 1, sourceTileId: 1, x: 10.2, y: 10.5, vx: 6, vy: 0, angle: 0, speed: 6, damage: 10, radius: 0.2, pierceLeft: 0, homing: 0, color: '#fff', life: 1, hitTiles: new Set() },
    { id: 2, ownerKind: 'player', sourceEntityId: 1, sourceTileId: 1, x: 11.2, y: 10.5, vx: 6, vy: 0, angle: 0, speed: 6, damage: 10, radius: 0.2, pierceLeft: 0, homing: 0, color: '#fff', life: 1, hitTiles: new Set() }
  );
  updateBullets(world, 1 / 60);
  assert.equal(world.enemies.length, 1, 'Must produce exactly 1 surviving enemy');
  assert.equal(world.enemies[0].tiles.length, 1, 'Only the 50 HP tile should remain');
  assert.ok(world.enemies[0].tiles[0].hp > 0, 'No zombie dead tiles allowed');
});

test('11. Disconnected overhangs split into separate wrecks & tilesCaptured is exact', () => {
  const world = createWorld({ seed: 11, empty: true });
  world.player.gx = 14;
  world.player.gy = 20;
  world.player.constructRadius = 1; // Zone X: [13..15], Y: [19..21]

  // 5-tile horizontal enemy at y=19 (adjacent to player core at 14,20) spanning x=12..16 -> x=12 and x=16 both overhang!
  world.enemies.push({
    id: world.nextEntityId++,
    kind: 'enemy',
    gx: 14,
    gy: 19,
    moveAccX: 0,
    moveAccY: 0,
    immune: false,
    tiles: [
      { id: world.nextTileId++, dx: -2, dy: 0, hp: 20, maxHp: 20, shooter: null, hitFlash: 0 },
      { id: world.nextTileId++, dx: -1, dy: 0, hp: 20, maxHp: 20, shooter: null, hitFlash: 0 },
      { id: world.nextTileId++, dx: 0, dy: 0, hp: 20, maxHp: 20, shooter: null, hitFlash: 0 },
      { id: world.nextTileId++, dx: 1, dy: 0, hp: 20, maxHp: 20, shooter: null, hitFlash: 0 },
      { id: world.nextTileId++, dx: 2, dy: 0, hp: 20, maxHp: 20, shooter: null, hitFlash: 0 },
    ],
  });

  performTouchCapture(world);
  assert.equal(world.player.tiles.length, 4); // Core + 3 inside
  assert.equal(world.tilesCaptured, 3);
  assert.equal(world.wrecks.length, 2, 'Two disconnected overhangs must spawn 2 separate wrecks');
});

test('12. Rotation never merges immune enemies', () => {
  const world = createWorld({ seed: 12, empty: true });
  world.player.gx = 14;
  world.player.gy = 20;
  const normal = {
    id: world.nextEntityId++,
    kind: 'enemy',
    gx: 14,
    gy: 18,
    moveAccX: 0,
    moveAccY: 0,
    immune: false,
    tiles: [
      { id: world.nextTileId++, dx: 0, dy: 0, hp: 20, maxHp: 20, shooter: { weaponId: 'autocannon', angle: Math.PI / 2, damage: 10, cooldown: 1 }, hitFlash: 0 },
      { id: world.nextTileId++, dx: 1, dy: 0, hp: 20, maxHp: 20, shooter: null, hitFlash: 0 },
    ],
  };
  const elite = {
    id: world.nextEntityId++,
    kind: 'enemy',
    gx: 14,
    gy: 18,
    moveAccX: 0,
    moveAccY: 0,
    immune: true,
    tiles: [
      { id: world.nextTileId++, dx: 0, dy: 0, hp: 100, maxHp: 100, shooter: { weaponId: 'railgun', angle: Math.PI / 2, damage: 20, cooldown: 1 }, hitFlash: 0 },
    ],
  };
  world.enemies.push(normal, elite);
  performRotateInZone(world);
  assert.equal(world.enemies.length, 2, 'Immune enemy must not be merged by rotation');
});

test('13. Layout buttons never overlap (2 mobile buttons, 0 desktop buttons, bigger web LCD)', () => {
  for (const [w, h] of [[390, 844], [360, 640], [412, 915], [1280, 720]]) {
    const layout = computeLayout(w, h);
    const list = Object.values(layout.buttons);
    const fieldBottom = layout.fieldY + layout.fieldH + 4;
    if (layout.isPortrait) {
      assert.equal(list.length, 2, `${w}x${h}: mobile should have exactly 2 buttons (ROT, SKL)`);
      assert.equal(layout.buttons.capture, undefined, 'CAP button must be removed');
    } else {
      assert.equal(list.length, 0, `${w}x${h}: desktop should have 0 on-canvas touch buttons`);
      assert.ok(layout.fieldH >= h * 0.85, `${w}x${h}: desktop LCD playfield should fill >=85% viewport height`);
    }
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (layout.isPortrait) {
        assert.ok(a.y - a.r >= fieldBottom, `${w}x${h}: ${a.label} overlaps playfield bottom`);
      }
      assert.ok(a.y + a.r <= h, `${w}x${h}: ${a.label} clipped at bottom`);
      assert.ok(a.x - a.r >= 0 && a.x + a.r <= w, `${w}x${h}: ${a.label} clipped horizontally`);
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        assert.ok(dist > (a.r + b.r) * 1.12, `${w}x${h}: ${a.label} overlaps ${b.label} (dist=${dist.toFixed(1)})`);
      }
    }
    assert.ok(layout.pauseBtn, `${w}x${h}: pauseBtn must exist`);
  }
});

test('14. Rotation clash destroying Core short-circuits tick (no double explosion)', () => {
  const world = createWorld({ seed: 14, empty: true });
  world.player.gx = 14;
  world.player.gy = 20;
  // Place enemy whose 90 CW rotation lands directly on (14,20) with 150 HP > 100 Core HP
  world.enemies.push({
    id: world.nextEntityId++,
    kind: 'enemy',
    gx: 14,
    gy: 20,
    moveAccX: 0,
    moveAccY: 0,
    immune: false,
    tiles: [
      { id: world.nextTileId++, dx: 0, dy: 0, hp: 150, maxHp: 150, shooter: { weaponId: 'autocannon', angle: Math.PI / 2, damage: 10, cooldown: 1 }, hitFlash: 0 },
    ],
  });
  stepWorld(world, { rotatePressed: true }, 1 / 60);
  assert.equal(world.status, 'gameover');
  assert.equal(world.explosions.length, 1, 'Core loss must trigger exactly 1 explosion, not 2');
});

test('15. Auto touch-to-capture welds without any key & stays welded across movement', () => {
  const world = createWorld({ seed: 15, empty: true });
  assert.equal(world.energy, undefined, 'Energy gauge must be completely removed');
  assert.equal(world.captureActive, undefined, 'captureActive flag must be completely removed');
  assert.equal(typeof world.skillCooldown, 'number', 'Skill cooldown must be tracked');
  world.player.gx = 14;
  world.player.gy = 20;
  world.enemies.push({
    id: world.nextEntityId++,
    kind: 'enemy',
    gx: 15,
    gy: 20,
    moveAccX: 0,
    moveAccY: 0,
    immune: false,
    tiles: [
      { id: world.nextTileId++, dx: 0, dy: 0, hp: 30, maxHp: 30, shooter: { weaponId: 'autocannon', angle: -Math.PI / 2, damage: 10, cooldown: 5 }, hitFlash: 0 },
      { id: world.nextTileId++, dx: 1, dy: 0, hp: 30, maxHp: 30, shooter: null, hitFlash: 0 },
    ],
  });

  // No capture key needed — 1 tick of contact auto-welds both tiles!
  stepWorld(world, {}, 1 / 60);
  assert.equal(world.enemies.length, 0);
  assert.equal(world.player.tiles.length, 3);

  // Move around for 60 ticks -> captured tiles must remain attached!
  for (let i = 0; i < 60; i++) {
    stepWorld(world, { moveX: -1, moveY: -0.5 }, 1 / 60);
  }
  assert.equal(world.player.tiles.length, 3, 'Captured tiles must stay welded during movement');
  assert.equal(world.wrecks.length, 0, 'Captured tiles must not detach into wrecks');
});

test('16. Contact outside Construction Zone does not phantom-capture & eject disconnected tiles', () => {
  const world = createWorld({ seed: 16, empty: true });
  world.player.gx = 14;
  world.player.gy = 20;
  world.player.constructRadius = 1; // Zone X: [13..15], Y: [19..21]
  // Player has an armor tile at (15,20); enemy has a bridge at (16,20) OUTSIDE zone and a tail at (16,19)->(15,19) INSIDE zone (not touching player directly? Wait: (15,19) touches (15,20)!)
  // Better: enemy touches player at (15,20) via (16,20) OUTSIDE zone, and loops via (16,18)->(14,18)->(14,19) wait (14,19) touches Core (14,20)!
  // Clean case: Core at (14,20), constructRadius=1. Enemy has (16,20) outside zone touching (15,20) NO—put player arm at (15,20), enemy at (16,20) outside zone + (16,21) outside + (15,21) inside? (15,21) touches (15,20).
  // Put player arm at (15,20), enemy at (16,20)[outside], (16,21)[outside], (16,22)[outside], (15,22)[outside], (14,22)[outside], (13,22)[outside], (13,21)[inside, NOT adjacent to (14,20) or (15,20)!]
  world.player.tiles.push({ id: world.nextTileId++, dx: 1, dy: 0, hp: 30, maxHp: 30, isCore: false, shooter: null, hitFlash: 0 });
  world.enemies.push({
    id: world.nextEntityId++,
    kind: 'enemy',
    gx: 14,
    gy: 20,
    moveAccX: 0,
    moveAccY: 0,
    immune: false,
    tiles: [
      { id: world.nextTileId++, dx: 2, dy: 0, hp: 20, maxHp: 20, shooter: { weaponId: 'autocannon', angle: Math.PI / 2, damage: 10, cooldown: 5 }, hitFlash: 0 },
      { id: world.nextTileId++, dx: 2, dy: 2, hp: 20, maxHp: 20, shooter: null, hitFlash: 0 },
      { id: world.nextTileId++, dx: -1, dy: 1, hp: 20, maxHp: 20, shooter: null, hitFlash: 0 }, // inside zone at (13,21), NOT orthogonally adjacent to Core (14,20) or (15,20)
    ],
  });
  const captured = performTouchCapture(world);
  assert.equal(captured, false, 'Disconnected inside tile must not trigger phantom capture/eject');
  assert.equal(world.enemies.length, 1);
  assert.equal(world.wrecks.length, 0);
});

test('17. Diagonal bullets step through integer LCD cells (gx, gy)', () => {
  const world = createWorld({ seed: 17, empty: true });
  world.bullets.push({
    id: 99,
    ownerKind: 'player',
    sourceEntityId: 1,
    sourceTileId: 1,
    x: 10.5,
    y: 20.5,
    gx: 10,
    gy: 20,
    vx: 12,
    vy: -12,
    angle: -Math.PI / 4,
    speed: Math.hypot(12, -12),
    damage: 10,
    radius: 0.2,
    pierceLeft: 0,
    homing: 0,
    color: '#ffe066',
    life: 2,
    hitTiles: new Set(),
  });
  const visited = new Set();
  for (let i = 0; i < 15; i++) {
    updateBullets(world, 1 / 60);
    const b = world.bullets[0];
    assert.ok(Number.isInteger(b.gx) && Number.isInteger(b.gy), 'Bullet gx/gy must always be integers');
    visited.add(`${b.gx},${b.gy}`);
  }
  assert.ok(visited.size >= 3, `Diagonal bullet should step through multiple integer LCD cells, got ${visited.size}`);
});

test('18. Captured turrets automatically re-aim outward away from Core', () => {
  const world = createWorld({ seed: 18, empty: true });
  world.player.gx = 14;
  world.player.gy = 20;
  // Enemy touching top of Core at (14,19) with turret initially aimed DOWN (+PI/2, straight into Core!)
  world.enemies.push({
    id: world.nextEntityId++,
    kind: 'enemy',
    gx: 14,
    gy: 19,
    moveAccX: 0,
    moveAccY: 0,
    immune: false,
    tiles: [
      { id: world.nextTileId++, dx: 0, dy: 0, hp: 30, maxHp: 30, shooter: { weaponId: 'autocannon', angle: Math.PI / 2, damage: 10, cooldown: 0.5 }, hitFlash: 0 },
    ],
  });
  performTouchCapture(world);
  const captured = world.player.tiles.find((t) => !t.isCore);
  assert.ok(captured && captured.shooter, 'Captured turret must exist on player');
  // Outward from Core for tile (0, -1) is UP (-PI/2), definitely NOT downward (+PI/2)!
  assert.ok(Math.sin(captured.shooter.angle) < -0.5, `Expected outward upward angle, got ${captured.shooter.angle}`);
});

test('19. Magnetic Construction Zone pulls non-immune enemy smoothly into clean weld', () => {
  const world = createWorld({ seed: 19, empty: true });
  world.spawnTimer = 99;
  world.player.gx = 14;
  world.player.gy = 20;
  world.player.constructRadius = 3;
  // Place enemy at (14, 17) — inside zone, 3 cells above Core (not touching yet)
  world.enemies.push({
    id: world.nextEntityId++,
    kind: 'enemy',
    gx: 14,
    gy: 17,
    moveAccX: 0,
    moveAccY: 0,
    immune: false,
    tiles: [
      { id: world.nextTileId++, dx: 0, dy: 0, hp: 30, maxHp: 30, shooter: { weaponId: 'autocannon', angle: Math.PI / 2, damage: 10, cooldown: 10 }, hitFlash: 0 },
    ],
  });
  // Step 1.5 seconds with zero player input — magnet should pull it in and weld it cleanly!
  for (let i = 0; i < 90; i++) {
    stepWorld(world, {}, 1 / 60);
  }
  assert.equal(world.enemies.length, 0, 'Magnetized enemy should be pulled in and welded');
  assert.equal(world.player.tiles.length, 2, 'Core + magnetized enemy tile should be welded');
  assert.equal(world.player.tiles[0].hp, 100, 'Clean magnetic weld should not damage Core');
});

test('20. Enemy inside Construction Zone is jammed and stops shooting', () => {
  const world = createWorld({ seed: 20, empty: true });
  world.player.gx = 14;
  world.player.gy = 20;
  world.player.constructRadius = 3;
  // Enemy inside Construction Zone with cooldown = 0 (ready to fire)
  world.enemies.push({
    id: world.nextEntityId++,
    kind: 'enemy',
    gx: 14,
    gy: 17,
    moveAccX: 0,
    moveAccY: 0,
    immune: false,
    tiles: [
      { id: world.nextTileId++, dx: 0, dy: 0, hp: 30, maxHp: 30, shooter: { weaponId: 'autocannon', angle: Math.PI / 2, damage: 10, cooldown: 0 }, hitFlash: 0 },
    ],
  });
  updateShooters(world, 1 / 60);
  const enemyBullets = world.bullets.filter((b) => b.ownerKind === 'enemy');
  assert.equal(enemyBullets.length, 0, 'Enemy inside Construction Zone must be jammed and not fire');

  // Move enemy outside Construction Zone -> should fire immediately
  world.enemies[0].gy = 10;
  updateShooters(world, 1 / 60);
  const enemyBulletsAfter = world.bullets.filter((b) => b.ownerKind === 'enemy');
  assert.ok(enemyBulletsAfter.length > 0, 'Enemy outside Construction Zone should shoot normally');
});

console.log(`\nAll ${passed} Phase 1 simulation tests PASSED!`);
