// TetriStriKe — Weapon archetypes (single source of truth)

export const WEAPONS = {
  core_cannon: {
    id: 'core_cannon',
    name: 'CORE',
    interval: 0.65,
    speed: 14,       // grid cells per second
    baseDamage: 12,
    pellets: 1,
    spreadRad: 0,
    radius: 0.24,
    pierce: 0,
    homing: 0,
    color: '#ffe066',
  },
  autocannon: {
    id: 'autocannon',
    name: 'AUTO',
    interval: 0.85,
    speed: 10.5,
    baseDamage: 8,
    pellets: 1,
    spreadRad: 0,
    radius: 0.2,
    pierce: 0,
    homing: 0,
    color: '#ff6b6b',
    spawnWeight: 1.4,
  },
  scattershot: {
    id: 'scattershot',
    name: 'SPREAD',
    interval: 1.55,
    speed: 9.0,
    baseDamage: 6,
    pellets: 3,
    spreadRad: 0.32,
    radius: 0.18,
    pierce: 0,
    homing: 0,
    color: '#ff9f43',
    spawnWeight: 0.9,
  },
  railgun: {
    id: 'railgun',
    name: 'RAIL',
    interval: 2.3,
    speed: 22,
    baseDamage: 22,
    pellets: 1,
    spreadRad: 0,
    radius: 0.22,
    pierce: 2,
    homing: 0,
    color: '#48dbfb',
    spawnWeight: 0.55,
  },
  missile: {
    id: 'missile',
    name: 'SEEKER',
    interval: 2.0,
    speed: 7.5,
    baseDamage: 16,
    pellets: 1,
    spreadRad: 0,
    radius: 0.28,
    pierce: 0,
    homing: 2.2,     // radians/sec turn rate
    color: '#ff6b9d',
    spawnWeight: 0.55,
  },
};

export const SPAWNABLE_WEAPONS = Object.values(WEAPONS).filter((w) => w.spawnWeight > 0);

export function rollWeapon(rng = Math.random) {
  let total = 0;
  for (const w of SPAWNABLE_WEAPONS) total += w.spawnWeight;
  let r = rng() * total;
  for (const w of SPAWNABLE_WEAPONS) {
    r -= w.spawnWeight;
    if (r <= 0) return w;
  }
  return SPAWNABLE_WEAPONS[0];
}
