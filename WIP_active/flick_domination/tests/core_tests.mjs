import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FlickTracker } from '../src/core/flick_input.js';
import {
  createDefaultBattleMap,
  generateBattleMap,
  BIOME_IDS,
  sampleTerrainAt,
  getShooterRangeMultiplier,
  getShellRangeCostMultiplier,
  getShellAltitudeAtProgress,
  getTargetKnockbackMultiplier,
  doesObstacleBlockShot,
  damageTerrainObject,
  resolveCircleWallCollision,
  resolveCircleRiverCollision,
  TERRAIN_HEIGHTS,
} from '../src/core/terrain_map.js';
import {
  createTurnState,
  resetUnitBudgetsForTurn,
  canUnitAct,
  spendUnitAction,
  pickPreferredModeForUnit,
  teamHasActionsRemaining,
  advanceTurnState,
} from '../src/core/turn_rules.js';
import { evaluateShotLine, chooseAiAction, simulateAiShootFlick } from '../src/core/tactical_ai.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`  ok - ${name}`);
  } catch (err) {
    console.error(`  FAIL - ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

console.log('Flick Domination core tests');

test('VERSION matches package.json', () => {
  const version = fs.readFileSync(path.join(root, 'VERSION'), 'utf8').trim();
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert.equal(pkg.version, version);
});

test('layout.json is valid JSON object', () => {
  const layout = JSON.parse(fs.readFileSync(path.join(root, 'src/config/layout.json'), 'utf8'));
  assert.equal(typeof layout, 'object');
  assert.notEqual(layout, null);
});

test('FlickTracker accepts fast straight upward flick', () => {
  const ft = new FlickTracker();
  ft.begin(1, 200, 600, 1000, 'green-1');
  ft.move(1, 200, 560, 1030);
  ft.move(1, 200, 500, 1060);
  const res = ft.end(1, 200, 440, 1090);
  assert.equal(res.ok, true);
  assert.equal(res.targetId, 'green-1');
  assert.ok(res.vy < -1000, `expected strong upward vy, got ${res.vy}`);
  assert.ok(Math.abs(res.vx) < 1e-6);
  assert.ok(res.power > 0.3);
});

test('FlickTracker rejects slow line-drawing drag', () => {
  const ft = new FlickTracker();
  ft.begin(1, 200, 600, 1000, 'green-1');
  ft.move(1, 200, 580, 1120);
  const res = ft.end(1, 200, 560, 1250);
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'too_slow');
});

test('FlickTracker auto-expires prolonged hold/drag during move', () => {
  const ft = new FlickTracker();
  ft.begin(1, 200, 600, 1000, 'green-1');
  const mid = ft.move(1, 200, 550, 1320);
  assert.equal(mid.expired, true);
  assert.equal(mid.reason, 'too_slow');
  assert.equal(ft.active, false);
});

test('FlickTracker rejects curved/scribbled line drawing', () => {
  const ft = new FlickTracker();
  ft.begin(1, 200, 600, 1000, 'green-1');
  ft.move(1, 280, 560, 1040);
  ft.move(1, 140, 520, 1080);
  const res = ft.end(1, 220, 570, 1120);
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'not_straight');
});

test('FlickTracker rejects tiny tap', () => {
  const ft = new FlickTracker();
  ft.begin(1, 200, 600, 1000, 'green-1');
  const res = ft.end(1, 202, 594, 1030);
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'too_short');
});

test('TerrainMap applies heavy river drag and bridge overrides river', () => {
  const map = generateBattleMap(104729, 'river_crossing');
  assert.ok(map.river.points.length >= 2);
  assert.ok(map.bridges.length >= 1);

  const bridge = map.bridges[0];
  const onBridge = sampleTerrainAt(map, bridge.x, bridge.y);
  assert.equal(onBridge.type, 'bridge');
  assert.ok(onBridge.dragMultiplier < 1.0);

  // Sample a river point away from the bridge
  const riverPt = map.river.points[0];
  const inRiver = sampleTerrainAt(map, riverPt.x + 80, riverPt.y);
  assert.equal(inRiver.type, 'river');
  assert.ok(inRiver.dragMultiplier > 3.0);
});

test('TerrainMap detects terraced hill slope, high-ground shot bonus, and forest cover', () => {
  const map = generateBattleMap(104729, 'river_crossing');
  assert.ok(map.hills.length >= 1);
  assert.ok(map.trees.length >= 1);

  const hill = map.hills[0];
  const hillCrest = sampleTerrainAt(map, hill.x, hill.y);
  assert.equal(hillCrest.type, 'hill');
  assert.equal(hillCrest.elevation, TERRAIN_HEIGHTS.hillCrest);

  const rangeBonus = getShooterRangeMultiplier(map, hill.x, hill.y, 1.0);
  assert.equal(rangeBonus.highGround, true);
  assert.ok(rangeBonus.multiplier > 1.4, `expected >1.4x range on hill crest, got ${rangeBonus.multiplier}`);
  assert.equal(rangeBonus.shotAltitude, 3.0);

  // Sample hill flank (rotated along local +X axis at 75% radius)
  const flankX = hill.x + Math.cos(hill.angle) * hill.rx * 0.75;
  const flankY = hill.y + Math.sin(hill.angle) * hill.rx * 0.75;
  const hillFlank = sampleTerrainAt(map, flankX, flankY);
  assert.equal(hillFlank.type, 'hill');
  assert.ok(Math.hypot(hillFlank.slopeX, hillFlank.slopeY) > 10);

  const tree = map.trees[0];
  const forest = sampleTerrainAt(map, tree.x, tree.y);
  assert.equal(forest.type, 'trees');
  assert.ok(forest.dragMultiplier > 2.2);

  const shellCost = getShellRangeCostMultiplier(map, tree.x, tree.y, 0, 1.0);
  assert.equal(shellCost.inForest, true);
  assert.ok(shellCost.cost > 1.5);

  // High-ground shot (altitude 3.0) clears treetops (1.8) cleanly
  const overTrees = getShellRangeCostMultiplier(map, tree.x, tree.y, 2.0, 3.0);
  assert.equal(overTrees.inForest, false);
  assert.equal(overTrees.cost, 1.0);

  // Ground shot (altitude 1.0) is blocked by a hill crest (elevation 2.0)
  const blockedHill = getShellRangeCostMultiplier(map, hill.x, hill.y, 0, 1.0);
  assert.equal(blockedHill.blockedByHill, true);

  // High-ground shot (altitude 3.0) clears hill crest (elevation 2.0)
  const overHill = getShellRangeCostMultiplier(map, hill.x, hill.y, 2.0, 3.0);
  assert.equal(overHill.blockedByHill, false);

  const coverKb = getTargetKnockbackMultiplier(map, tree.x, tree.y);
  assert.equal(coverKb.inCover, true);
  assert.ok(coverKb.multiplier <= 0.5);
});

test('generateBattleMap is deterministic per seed and keeps spawns clear across all biomes', () => {
  for (const biome of BIOME_IDS) {
    const a = generateBattleMap(424242, biome);
    const b = generateBattleMap(424242, biome);
    assert.deepEqual(a.walls, b.walls);
    assert.deepEqual(a.hills, b.hills);
    assert.equal(a.biome, biome);
    for (const s of a.spawns) {
      const t = sampleTerrainAt(a, s.x, s.y);
      assert.notEqual(t.type, 'river', `spawn ${s.id} in ${biome} must not be in river`);
      assert.notEqual(t.type, 'trees', `spawn ${s.id} in ${biome} must not be inside trees`);
    }
  }
});

test('resolveCircleWallCollision bounces disc off stone wall', () => {
  const wall = { x: 500, y: 500, w: 200, h: 40, angle: 0 };
  const hit = resolveCircleWallCollision(500, 540, 0, -500, 30, wall, 0.7);
  assert.equal(hit.hit, true);
  assert.ok(hit.y >= 550 - 1e-6);
  assert.ok(hit.vy > 300, `expected upward bounce vy, got ${hit.vy}`);
});

test('TurnRules enforces 1 move + 1 shoot per unit per turn and alternates teams', () => {
  const units = [
    { id: 'g1', team: 'green', alive: true },
    { id: 't1', team: 'tan', alive: true },
  ];
  const turn = createTurnState('green');
  resetUnitBudgetsForTurn(units, 'green');

  assert.equal(canUnitAct(turn, units[0], 'move'), true);
  assert.equal(canUnitAct(turn, units[0], 'shoot'), true);
  assert.equal(canUnitAct(turn, units[1], 'move'), false);

  assert.equal(spendUnitAction(units[0], 'move'), true);
  assert.equal(canUnitAct(turn, units[0], 'move'), false);
  assert.equal(pickPreferredModeForUnit(units[0], 'move'), 'shoot');

  assert.equal(spendUnitAction(units[0], 'shoot'), true);
  assert.equal(teamHasActionsRemaining(units, 'green'), false);

  const next = advanceTurnState(turn, units);
  assert.equal(next.ended, false);
  assert.equal(turn.activeTeam, 'tan');
  assert.equal(turn.turnNumber, 1);
  assert.equal(canUnitAct(turn, units[1], 'move'), true);
  assert.equal(canUnitAct(turn, units[0], 'move'), false);

  const backToGreen = advanceTurnState(turn, units);
  assert.equal(backToGreen.ended, false);
  assert.equal(turn.activeTeam, 'green');
  assert.equal(turn.turnNumber, 2);
});

test('TurnRules detects victory when opposing squad is eliminated', () => {
  const units = [
    { id: 'g1', team: 'green', alive: true },
    { id: 't1', team: 'tan', alive: false },
  ];
  const turn = createTurnState('green');
  const res = advanceTurnState(turn, units);
  assert.equal(res.ended, true);
  assert.equal(res.winner, 'green');
  assert.equal(turn.winner, 'green');
});

test('TacticalAI shoots when enemy is in clear line of sight and prioritizes low HP', () => {
  const map = generateBattleMap(101, 'plains');
  map.walls = [];
  const units = [
    { id: 't1', team: 'tan', x: 750, y: 600, hp: 3, alive: true, movesLeft: 1, shotsLeft: 1 },
    { id: 'g1', team: 'green', x: 750, y: 1100, hp: 3, alive: true, movesLeft: 0, shotsLeft: 0 },
    { id: 'g2', team: 'green', x: 920, y: 1100, hp: 1, alive: true, movesLeft: 0, shotsLeft: 0 },
  ];
  const turn = createTurnState('tan');
  const plan = chooseAiAction(map, units, turn, () => 0.5);
  assert.equal(plan.action, 'flick');
  assert.equal(plan.mode, 'shoot');
  assert.equal(plan.unitId, 't1');
  // Aiming toward g2 (x=920 > 750), so dirX should be positive
  assert.ok(plan.dirX > 0.2, `expected AI to prioritize 1-HP target g2, got dirX=${plan.dirX}`);
});

test('Altitude & destructible terrain: shot altitude drops over distance (short walls clear up close, block from far)', () => {
  const map = generateBattleMap(101, 'plains');
  map.hills = [];
  map.trees = [];
  const shortWallClose = { id: 'w-short-near', kind: 'short', x: 750, y: 840, w: 240, h: 40, height: TERRAIN_HEIGHTS.shortWall, hp: 6, maxHp: 6, destroyed: false, angle: 0 };
  const shortWallFar = { id: 'w-short-far', kind: 'short', x: 750, y: 1220, w: 240, h: 40, height: TERRAIN_HEIGHTS.shortWall, hp: 6, maxHp: 6, destroyed: false, angle: 0 };
  const tallWall = { id: 'w-tall', kind: 'tall', x: 750, y: 840, w: 240, h: 52, height: TERRAIN_HEIGHTS.tallWall, hp: 2, maxHp: 8, destroyed: false, angle: 0 };
  const shooter = { id: 't1', team: 'tan', x: 750, y: 600, hp: 3, height: 1.0, alive: true, movesLeft: 1, shotsLeft: 1 };
  const nearTarget = { id: 'g1', team: 'green', x: 750, y: 1120, hp: 3, height: 1.0, alive: true, movesLeft: 0, shotsLeft: 0 };
  const farTarget = { id: 'g2', team: 'green', x: 750, y: 1420, hp: 3, height: 1.0, alive: true, movesLeft: 0, shotsLeft: 0 };

  // Altitude drops parabolically with traveled distance
  assert.ok(getShellAltitudeAtProgress(1.0, 200, 980) > TERRAIN_HEIGHTS.shortWall);
  assert.ok(getShellAltitudeAtProgress(1.0, 620, 980) < TERRAIN_HEIGHTS.shortWall);

  // Close short wall (240px away): ground infantry clears it cleanly
  map.walls = [shortWallClose];
  const overCloseShort = evaluateShotLine(map, [shooter, nearTarget], shooter, nearTarget);
  assert.equal(overCloseShort.clear, true);

  // Distant short wall (620px away): shell altitude has dropped below 0.75, so short wall blocks it!
  map.walls = [shortWallFar];
  const intoFarShort = evaluateShotLine(map, [shooter, farTarget], shooter, farTarget);
  assert.equal(intoFarShort.clear, false);
  assert.equal(intoFarShort.blockedBy, 'wall');

  // Tall wall (1.65) blocks ground infantry (1.0) even up close
  map.walls = [tallWall];
  const intoTall = evaluateShotLine(map, [shooter, nearTarget], shooter, nearTarget);
  assert.equal(intoTall.clear, false);
  assert.equal(intoTall.blockedBy, 'wall');

  // High-ground shooter (altitude 3.0) clears tall wall (1.65)
  assert.equal(doesObstacleBlockShot(3.0, tallWall.height), false);

  // Damaging tall wall down to 0 destroys it and opens line of sight
  const r1 = damageTerrainObject(tallWall, 1);
  assert.equal(r1.destroyed, false);
  assert.equal(tallWall.hp, 1);
  const r2 = damageTerrainObject(tallWall, 1);
  assert.equal(r2.destroyed, true);
  assert.equal(tallWall.destroyed, true);
  const afterBreach = evaluateShotLine(map, [shooter, nearTarget], shooter, nearTarget);
  assert.equal(afterBreach.clear, true);
});

test('River is impassable except across an intact stone bridge', () => {
  const map = generateBattleMap(104729, 'river_crossing');
  const bridge = map.bridges[0];

  // Unit on intact stone bridge is NOT blocked by river
  const onBridge = resolveCircleRiverCollision(bridge.x, bridge.y, 0, 400, 46, map, 0.45);
  assert.equal(onBridge.hit, false);

  // Unit trying to enter river away from bridge is blocked and bounced back
  const riverPt = map.river.points[0];
  const inRiver = resolveCircleRiverCollision(riverPt.x + 80, riverPt.y, 0, 400, 46, map, 0.45);
  assert.equal(inRiver.hit, true);

  // Once the bridge is destroyed, crossing that spot is blocked by the river
  bridge.destroyed = true;
  const onCollapsedBridge = resolveCircleRiverCollision(bridge.x, bridge.y, 0, 400, 46, map, 0.45);
  assert.equal(onCollapsedBridge.hit, true);
});

test('TacticalAI uses simulated physical flicks with range-scaled variance', () => {
  let seed = 17;
  const rng = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  let closeErrSum = 0;
  let farErrSum = 0;
  const samples = 40;
  for (let i = 0; i < samples; i += 1) {
    const closeFlick = simulateAiShootFlick(0, 0.7, 0.15, rng);
    const farFlick = simulateAiShootFlick(0, 0.7, 0.9, rng);
    closeErrSum += Math.abs(closeFlick.angleError);
    farErrSum += Math.abs(farFlick.angleError);
  }
  assert.ok(closeErrSum > 0.2, 'AI flicks should have realistic angular imperfection');
  assert.ok(farErrSum > closeErrSum, 'Long-range AI flicks should have wider scatter than close shots');
});

test('TacticalAI moves forward when enemies are out of shot range and avoids tall-wall-blocked shots', () => {
  const map = generateBattleMap(101, 'plains');
  map.walls = [{ id: 'w1', kind: 'tall', x: 750, y: 900, w: 240, h: 52, height: TERRAIN_HEIGHTS.tallWall, hp: 8, maxHp: 8, destroyed: false, angle: 0 }];
  const units = [
    { id: 't1', team: 'tan', x: 750, y: 500, hp: 3, height: 1.0, alive: true, movesLeft: 1, shotsLeft: 1 },
    { id: 'g1', team: 'green', x: 750, y: 1300, hp: 3, height: 1.0, alive: true, movesLeft: 0, shotsLeft: 0 },
  ];
  const line = evaluateShotLine(map, units, units[0], units[1]);
  assert.equal(line.clear, false);
  assert.equal(line.blockedBy, 'wall');

  const turn = createTurnState('tan');
  const plan = chooseAiAction(map, units, turn, () => 0.5);
  assert.equal(plan.action, 'flick');
  assert.equal(plan.mode, 'move');
  assert.equal(plan.unitId, 't1');
  assert.ok(plan.dirY > 0.3, `expected southward advance, got dirY=${plan.dirY}`);
});

if (!process.exitCode) {
  console.log(`Passed ${passed} tests.`);
}
