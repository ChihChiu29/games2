/**
 * Tactical Flick AI (Single Source of Truth)
 *
 * Pure JS decision engine for the Warm Sand Tan squad.
 * Uses the exact same terrain & wall geometry as the runtime:
 *  - Evaluates clear-shot line of sight (avoiding walls & friendly fire)
 *  - Prioritizes KOs (low HP enemies) and high-ground hill crests
 *  - Routes across stone bridges when separated by a river
 *  - Adds subtle tabletop flick jitter so shots feel physical, not aimbot-perfect
 */

import {
  sampleTerrainAt,
  getShooterRangeMultiplier,
  getShellRangeCostMultiplier,
  getShellAltitudeAtProgress,
  doesObstacleBlockShot,
  resolveCircleWallCollision,
  resolveCircleRiverCollision,
  isPointInRiver,
  UNIT_HEIGHTS,
} from './terrain_map.js';
import { canUnitAct, unitHasAnyAction } from './turn_rules.js';

const AI_CONSTANTS = Object.freeze({
  discRadius: 46,
  baseShotRange: 980,
  // Human-like simulated flick variance (Gaussian-like distribution via sum of 3 uniforms)
  shootBaseAngleSpreadRad: 0.095, // ~5.4 deg base human flick variance
  shootRangeAngleSpreadRad: 0.085, // additional spread on long-range flicks
  shootPowerSpread: 0.22, // ±22% human flick force variance
  moveAngleSpreadRad: 0.11,
  moveSpeedSpread: 0.14,
  minMoveSpeed: 640,
  maxMoveSpeed: 1760,
});

/**
 * Zero-mean bell-shaped random in [-1, 1] (average of 3 uniforms) for natural human flick error.
 */
function sampleHumanNoise(rng) {
  return ((rng() + rng() + rng()) / 3 - 0.5) * 2;
}

/**
 * Simulates a physical thumb flick for AI shooting so shots are realistic and fallible.
 * Longer shots have wider angular scatter and force variance, just like a real player flicking.
 */
export function simulateAiShootFlick(rawAngle, idealPower, rangeRatio, rng = Math.random) {
  const clampedRange = Math.max(0, Math.min(1, rangeRatio));
  const angleSpread =
    AI_CONSTANTS.shootBaseAngleSpreadRad + clampedRange * AI_CONSTANTS.shootRangeAngleSpreadRad;
  const angleError = sampleHumanNoise(rng) * angleSpread;
  const angleRad = rawAngle + angleError;

  const powerError = sampleHumanNoise(rng) * AI_CONSTANTS.shootPowerSpread;
  const power = Math.max(0.32, Math.min(1.0, idealPower + powerError));

  return {
    angleRad,
    dirX: Math.cos(angleRad),
    dirY: Math.sin(angleRad),
    power,
    angleError,
    powerError,
  };
}

/**
 * Simulates a lightweight straight-line shell ray to see if `shooter` has a clean shot on `target`.
 */
export function evaluateShotLine(map, units, shooter, target) {
  const dx = target.x - shooter.x;
  const dy = target.y - shooter.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 1) return { clear: false, dist: 0, effectiveDist: 0, maxRange: 0 };

  const dirX = dx / dist;
  const dirY = dy / dist;
  const unitHeight = shooter.height ?? UNIT_HEIGHTS.infantry;
  const { multiplier: rangeMult, groundElevation, shotAltitude } = getShooterRangeMultiplier(
    map,
    shooter.x,
    shooter.y,
    unitHeight,
  );
  const maxRange = AI_CONSTANTS.baseShotRange * rangeMult;

  const step = 28;
  const startOffset = AI_CONSTANTS.discRadius * 0.95;
  let effectiveDist = 0;

  for (let d = startOffset; d < dist - AI_CONSTANTS.discRadius * 0.8; d += step) {
    const px = shooter.x + dirX * d;
    const py = shooter.y + dirY * d;
    const currentAlt = getShellAltitudeAtProgress(shotAltitude, effectiveDist, maxRange);

    // Check wall obstruction using distance-dropping altitude (short walls clear up close, block from far)
    for (const wall of map.walls || []) {
      if (wall.destroyed) continue;
      const wallTop = Math.max(0, sampleTerrainAt(map, wall.x, wall.y).elevation) + (wall.height ?? 0.75);
      if (!doesObstacleBlockShot(currentAlt, wallTop)) continue;
      const hit = resolveCircleWallCollision(px, py, dirX * 1000, dirY * 1000, 9, wall, 0.8);
      if (hit.hit) {
        return { clear: false, blockedBy: 'wall', dist, effectiveDist, maxRange };
      }
    }

    // Avoid shooting through friendly units
    for (const u of units) {
      if (!u.alive || u.id === shooter.id || u.id === target.id) continue;
      if (u.team === shooter.team && Math.hypot(px - u.x, py - u.y) < AI_CONSTANTS.discRadius * 1.15) {
        return { clear: false, blockedBy: 'ally', dist, effectiveDist, maxRange };
      }
    }

    const { cost, blockedByHill } = getShellRangeCostMultiplier(
      map,
      px,
      py,
      groundElevation,
      currentAlt,
    );
    if (blockedByHill) {
      return { clear: false, blockedBy: 'hill', dist, effectiveDist, maxRange };
    }
    effectiveDist += step * cost;
    if (effectiveDist > maxRange * 0.95) {
      return { clear: false, blockedBy: 'range', dist, effectiveDist, maxRange };
    }
  }

  return { clear: true, blockedBy: null, dist, effectiveDist, maxRange };
}

function isStraightPathWallBlocked(map, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const dist = Math.hypot(dx, dy);
  if (dist < 1) return false;
  const dirX = dx / dist;
  const dirY = dy / dist;
  const step = 36;
  for (let d = 50; d < dist - 30; d += step) {
    const px = ax + dirX * d;
    const py = ay + dirY * d;
    for (const wall of map.walls || []) {
      if (wall.destroyed) continue;
      const hit = resolveCircleWallCollision(px, py, dirX * 500, dirY * 500, AI_CONSTANTS.discRadius * 0.85, wall, 0.7);
      if (hit.hit) return true;
    }
    const riverHit = resolveCircleRiverCollision(px, py, dirX * 500, dirY * 500, AI_CONSTANTS.discRadius * 0.85, map, 0.45);
    if (riverHit.hit) return true;
  }
  return false;
}

function pickBestTargetForShot(map, units, shooter) {
  const enemies = units.filter((u) => u.alive && u.team !== shooter.team);
  let best = null;
  let bestScore = -Infinity;

  for (const enemy of enemies) {
    const line = evaluateShotLine(map, units, shooter, enemy);
    if (!line.clear) continue;
    // Prefer low-HP enemies (secure KOs) and closer targets
    const hpBonus = (4 - enemy.hp) * 260;
    const score = hpBonus - line.effectiveDist * 0.55;
    if (score > bestScore) {
      bestScore = score;
      best = { enemy, line, score };
    }
  }
  return best;
}

function pickMoveGoal(map, units, unit) {
  const enemies = units.filter((u) => u.alive && u.team !== unit.team);
  if (enemies.length === 0) return null;

  // Nearest enemy
  let nearest = enemies[0];
  let nearestDist = Math.hypot(nearest.x - unit.x, nearest.y - unit.y);
  for (const e of enemies) {
    const d = Math.hypot(e.x - unit.x, e.y - unit.y);
    if (d < nearestDist) {
      nearest = e;
      nearestDist = d;
    }
  }

  // 1. Check if a nearby terraced hill crest is unoccupied and tactically useful
  for (const hill of map.hills || []) {
    const distToHill = Math.hypot(hill.x - unit.x, hill.y - unit.y);
    const hillToEnemy = Math.hypot(nearest.x - hill.x, nearest.y - hill.y);
    if (distToHill > 95 && distToHill < 580 && hillToEnemy < 1050) {
      const occupied = units.some(
        (u) => u.alive && u.id !== unit.id && Math.hypot(u.x - hill.x, u.y - hill.y) < 110,
      );
      if (!occupied && !isStraightPathWallBlocked(map, unit.x, unit.y, hill.x, hill.y)) {
        return { x: hill.x, y: hill.y, desiredDist: distToHill, reason: 'high_ground' };
      }
    }
  }

  // 2. If a river sits between unit and nearest enemy, route toward the nearest stone bridge
  const midX = (unit.x + nearest.x) * 0.5;
  const midY = (unit.y + nearest.y) * 0.5;
  const intactBridges = (map.bridges || []).filter((b) => !b.destroyed);
  if (intactBridges.length > 0 && isPointInRiver(map, midX, midY, 35)) {
    const bridge = intactBridges[0];
    const distToBridge = Math.hypot(bridge.x - unit.x, bridge.y - unit.y);
    if (distToBridge > 90) {
      return { x: bridge.x, y: bridge.y, desiredDist: Math.min(distToBridge + 120, 620), reason: 'bridge' };
    }
  }

  // 3. Advance toward nearest enemy, sidestepping if a wall blocks the direct line
  const dx = nearest.x - unit.x;
  const dy = nearest.y - unit.y;
  const baseAngle = Math.atan2(dy, dx);
  const desiredAdvance = Math.max(180, Math.min(540, nearestDist - 360));

  let chosenAngle = baseAngle;
  if (isStraightPathWallBlocked(map, unit.x, unit.y, unit.x + Math.cos(baseAngle) * desiredAdvance, unit.y + Math.sin(baseAngle) * desiredAdvance)) {
    // Try flanking left or right by 38 degrees
    const leftAng = baseAngle - 0.66;
    const rightAng = baseAngle + 0.66;
    const leftBlocked = isStraightPathWallBlocked(
      map,
      unit.x,
      unit.y,
      unit.x + Math.cos(leftAng) * desiredAdvance,
      unit.y + Math.sin(leftAng) * desiredAdvance,
    );
    const rightBlocked = isStraightPathWallBlocked(
      map,
      unit.x,
      unit.y,
      unit.x + Math.cos(rightAng) * desiredAdvance,
      unit.y + Math.sin(rightAng) * desiredAdvance,
    );
    if (!leftBlocked && rightBlocked) chosenAngle = leftAng;
    else if (!rightBlocked && leftBlocked) chosenAngle = rightAng;
    else chosenAngle = unit.x < map.width * 0.5 ? rightAng : leftAng;
  }

  return {
    x: unit.x + Math.cos(chosenAngle) * desiredAdvance,
    y: unit.y + Math.sin(chosenAngle) * desiredAdvance,
    desiredDist: desiredAdvance,
    reason: 'advance',
  };
}

/**
 * Picks the next single flick action for `turnState.activeTeam`, or `{ action: 'end_turn' }`.
 */
export function chooseAiAction(map, units, turnState, rng = Math.random) {
  const team = turnState?.activeTeam;
  if (!team || turnState.winner) return { action: 'end_turn' };

  const actionable = units.filter((u) => u.alive && u.team === team && unitHasAnyAction(u));
  if (actionable.length === 0) return { action: 'end_turn' };

  // 1. If any actionable unit has a clean shot right now, take the best shot first!
  let bestShot = null;
  for (const unit of actionable) {
    if (!canUnitAct(turnState, unit, 'shoot')) continue;
    const shot = pickBestTargetForShot(map, units, unit);
    if (shot && (!bestShot || shot.score > bestShot.score)) {
      bestShot = { unit, ...shot };
    }
  }

  if (bestShot) {
    const rawAngle = Math.atan2(
      bestShot.enemy.y - bestShot.unit.y,
      bestShot.enemy.x - bestShot.unit.x,
    );
    const rangeRatio = bestShot.line.effectiveDist / (bestShot.line.maxRange || 980);
    const idealPower = Math.min(0.95, Math.max(0.58, rangeRatio + 0.14));
    const flick = simulateAiShootFlick(rawAngle, idealPower, rangeRatio, rng);
    return {
      action: 'flick',
      unitId: bestShot.unit.id,
      mode: 'shoot',
      dirX: flick.dirX,
      dirY: flick.dirY,
      angleRad: flick.angleRad,
      power: flick.power,
      speed: 1200 + flick.power * 520,
      simulatedFlick: true,
    };
  }

  // 2. Otherwise move the first unit that still has a MOVE left
  const mover = actionable.find((u) => canUnitAct(turnState, u, 'move'));
  if (mover) {
    const goal = pickMoveGoal(map, units, mover);
    if (goal) {
      const rawAngle = Math.atan2(goal.y - mover.y, goal.x - mover.x);
      const jitter = sampleHumanNoise(rng) * AI_CONSTANTS.moveAngleSpreadRad;
      const angleRad = rawAngle + jitter;
      const speedVariance = 1 + sampleHumanNoise(rng) * AI_CONSTANTS.moveSpeedSpread;
      // Approximate slide speed on wool felt (~2.6 * desiredDist)
      const speed = Math.min(
        AI_CONSTANTS.maxMoveSpeed,
        Math.max(AI_CONSTANTS.minMoveSpeed, goal.desiredDist * 2.75 * speedVariance),
      );
      const power = Math.min(1, Math.max(0.25, (speed - 450) / 1400));
      return {
        action: 'flick',
        unitId: mover.id,
        mode: 'move',
        dirX: Math.cos(angleRad),
        dirY: Math.sin(angleRad),
        angleRad,
        speed,
        power,
        simulatedFlick: true,
      };
    }
  }

  // 3. Only shots left, no clean line of sight — end turn cleanly instead of firing into walls
  return { action: 'end_turn' };
}
