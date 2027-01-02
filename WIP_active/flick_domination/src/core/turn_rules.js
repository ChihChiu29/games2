/**
 * Turn-Based Rules & Action Budget (Single Source of Truth)
 *
 * Pure JS state helpers shared by Phaser runtime and Node tests:
 *  - Alternating teams: 'green' -> 'tan' -> 'green'
 *  - Per turn, each alive unit on the active team gets 1 MOVE and 1 SHOOT
 *  - Auto-selects remaining action / next actionable teammate / victory detection
 */

export const DEFAULT_UNIT_BUDGET = Object.freeze({
  movesPerTurn: 1,
  shotsPerTurn: 1,
});

export function createTurnState(startingTeam = 'green') {
  return {
    activeTeam: startingTeam,
    turnNumber: 1,
    winner: null,
  };
}

export function resetUnitBudgetsForTurn(units, activeTeam, budget = DEFAULT_UNIT_BUDGET) {
  for (const u of units) {
    if (!u.alive || u.team !== activeTeam) {
      u.movesLeft = 0;
      u.shotsLeft = 0;
    } else {
      u.movesLeft = budget.movesPerTurn;
      u.shotsLeft = budget.shotsPerTurn;
    }
  }
}

export function canUnitAct(turnState, unit, mode) {
  if (!turnState || turnState.winner) return false;
  if (!unit || !unit.alive) return false;
  if (unit.team !== turnState.activeTeam) return false;
  if (mode === 'move') return (unit.movesLeft || 0) > 0;
  if (mode === 'shoot') return (unit.shotsLeft || 0) > 0;
  return false;
}

export function unitHasAnyAction(unit) {
  if (!unit || !unit.alive) return false;
  return (unit.movesLeft || 0) > 0 || (unit.shotsLeft || 0) > 0;
}

export function spendUnitAction(unit, mode) {
  if (mode === 'move' && unit.movesLeft > 0) {
    unit.movesLeft -= 1;
    return true;
  }
  if (mode === 'shoot' && unit.shotsLeft > 0) {
    unit.shotsLeft -= 1;
    return true;
  }
  return false;
}

export function pickPreferredModeForUnit(unit, currentMode = 'move') {
  if (!unit || !unit.alive) return 'move';
  if (currentMode === 'move' && unit.movesLeft > 0) return 'move';
  if (currentMode === 'shoot' && unit.shotsLeft > 0) return 'shoot';
  if (unit.movesLeft > 0) return 'move';
  if (unit.shotsLeft > 0) return 'shoot';
  return currentMode;
}

export function teamHasActionsRemaining(units, team) {
  return units.some((u) => u.alive && u.team === team && unitHasAnyAction(u));
}

export function findNextActionableUnit(units, team, preferredId = null) {
  if (preferredId) {
    const pref = units.find((u) => u.id === preferredId && u.alive && u.team === team && unitHasAnyAction(u));
    if (pref) return pref;
  }
  return units.find((u) => u.alive && u.team === team && unitHasAnyAction(u)) || null;
}

export function checkBattleWinner(units) {
  const greenAlive = units.some((u) => u.alive && u.team === 'green');
  const tanAlive = units.some((u) => u.alive && u.team === 'tan');
  if (greenAlive && tanAlive) return null;
  if (greenAlive) return 'green';
  if (tanAlive) return 'tan';
  return 'draw';
}

export function advanceTurnState(turnState, units, budget = DEFAULT_UNIT_BUDGET) {
  const winner = checkBattleWinner(units);
  if (winner) {
    turnState.winner = winner;
    for (const u of units) {
      u.movesLeft = 0;
      u.shotsLeft = 0;
    }
    return { ended: true, winner };
  }

  const nextTeam = turnState.activeTeam === 'green' ? 'tan' : 'green';
  turnState.activeTeam = nextTeam;
  if (nextTeam === 'green') {
    turnState.turnNumber += 1;
  }
  resetUnitBudgetsForTurn(units, nextTeam, budget);
  return { ended: false, winner: null, activeTeam: nextTeam, turnNumber: turnState.turnNumber };
}
