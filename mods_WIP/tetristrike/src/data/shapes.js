// TetriStriKe — Polyomino shape definitions (single source of truth)

export const TETROMINOES = [
  { id: 'I', cells: [[0, 0], [1, 0], [2, 0], [3, 0]], minWave: 1, weight: 1.0 },
  { id: 'O', cells: [[0, 0], [1, 0], [0, 1], [1, 1]], minWave: 1, weight: 1.1 },
  { id: 'T', cells: [[0, 0], [1, 0], [2, 0], [1, 1]], minWave: 1, weight: 1.2 },
  { id: 'S', cells: [[1, 0], [2, 0], [0, 1], [1, 1]], minWave: 1, weight: 1.0 },
  { id: 'Z', cells: [[0, 0], [1, 0], [1, 1], [2, 1]], minWave: 1, weight: 1.0 },
  { id: 'J', cells: [[0, 0], [0, 1], [1, 1], [2, 1]], minWave: 1, weight: 1.0 },
  { id: 'L', cells: [[2, 0], [0, 1], [1, 1], [2, 1]], minWave: 1, weight: 1.0 },
  // Smaller / starter & compound shapes for richer variety
  { id: 'D2', cells: [[0, 0], [1, 0]], minWave: 1, weight: 0.7 },
  { id: 'L3', cells: [[0, 0], [0, 1], [1, 1]], minWave: 1, weight: 0.9 },
  { id: 'U5', cells: [[0, 0], [0, 1], [1, 1], [2, 1], [2, 0]], minWave: 2, weight: 0.8 },
  { id: 'X5', cells: [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2]], minWave: 3, weight: 0.6 },
];

export function pickShapeForWave(wave, rng = Math.random) {
  const pool = TETROMINOES.filter((s) => s.minWave <= wave);
  let total = 0;
  for (const s of pool) total += s.weight;
  let r = rng() * total;
  for (const s of pool) {
    r -= s.weight;
    if (r <= 0) return s;
  }
  return pool[pool.length - 1];
}
