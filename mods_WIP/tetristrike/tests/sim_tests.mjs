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
      captureHeld: i % 120 < 30,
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

test('13. Layout buttons never overlap each other or playfield bezel (mobile & desktop)', () => {
  for (const [w, h] of [[390, 844], [360, 640], [412, 915], [1280, 720]]) {
    const layout = computeLayout(w, h);
    const list = Object.values(layout.buttons);
    const fieldBottom = layout.fieldY + layout.fieldH + 4;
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

console.log(`\nAll ${passed} Phase 1 simulation tests PASSED!`);
