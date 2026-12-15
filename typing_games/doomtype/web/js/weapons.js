/**
 * DOOM & Quake Weapon Registry, Random Modifiers, and Level-Up Draft Builder.
 *
 * 13 iconic DOOM/Quake guns across 3 word-count tiers:
 * - 1-word (Fast/Light): Pistol, Combat Shotgun, Quake Nailgun, Machinegun
 * - 2-word (Heavy/Tactical): Super Shotgun, Plasma Rifle, Chaingun, Grenade Launcher, Flame Belcher, Quake Railgun
 * - 3-word (Devastators): Rocket Launcher, Quake Thunderbolt, BFG 9000
 */

export const MAX_OWNED_WEAPONS = 12;

export const WEAPON_DEFS = [
  // === 1-WORD LIGHT / FAST GUNS ===
  {
    id: "pistol",
    name: "UAC Pistol",
    tier: 1,
    tag: "FAST",
    color: "#e2e8f0",
    projColor: "#fde047",
    pellets: 2,
    spreadDeg: 6,
    speed: 620,
    damage: 16,
    pierce: 1,
    splash: 0,
    burn: 0,
    shieldMult: 1.0,
    armorPierce: false,
    knockback: 18,
    radius: 4,
    sfx: "pistol",
    desc: "Crisp twin high-velocity sidearm rounds",
  },
  {
    id: "shotgun",
    name: "Combat Shotgun",
    tier: 1,
    tag: "BUCK",
    color: "#f97316",
    projColor: "#fdba74",
    pellets: 5,
    spreadDeg: 24,
    speed: 520,
    damage: 11,
    pierce: 1,
    splash: 0,
    burn: 0,
    shieldMult: 1.0,
    armorPierce: false,
    knockback: 28,
    radius: 4,
    sfx: "shotgun",
    desc: "5 buckshot pellets in a 24-deg cone with pushback",
  },
  {
    id: "nailgun",
    name: "Quake Nailgun",
    tier: 1,
    tag: "FAST",
    color: "#cbd5e1",
    projColor: "#93c5fd",
    pellets: 6,
    spreadDeg: 14,
    speed: 680,
    damage: 9,
    pierce: 2,
    splash: 0,
    burn: 0,
    shieldMult: 1.1,
    armorPierce: false,
    knockback: 12,
    radius: 3,
    sfx: "nail",
    desc: "6 rapid piercing steel nails from Quake",
  },
  {
    id: "machinegun",
    name: "Heavy MG",
    tier: 1,
    tag: "RAPID",
    color: "#facc15",
    projColor: "#fef08a",
    pellets: 5,
    spreadDeg: 10,
    speed: 700,
    damage: 10,
    pierce: 1,
    splash: 0,
    burn: 0,
    shieldMult: 1.0,
    armorPierce: false,
    knockback: 14,
    radius: 3,
    sfx: "pistol",
    desc: "Tight 5-round high-speed rifle volley",
  },

  // === 2-WORD HEAVY / TACTICAL GUNS ===
  {
    id: "ssg",
    name: "Super Shotgun",
    tier: 2,
    tag: "BUCK",
    color: "#ea580c",
    projColor: "#fb923c",
    pellets: 10,
    spreadDeg: 38,
    speed: 500,
    damage: 14,
    pierce: 1,
    splash: 0,
    burn: 0,
    shieldMult: 1.0,
    armorPierce: false,
    knockback: 52,
    radius: 4,
    sfx: "ssg",
    desc: "10-pellet double-barrel blast with massive knockback",
  },
  {
    id: "plasma",
    name: "Plasma Rifle",
    tier: 2,
    tag: "SHIELD",
    color: "#38bdf8",
    projColor: "#7dd3fc",
    pellets: 7,
    spreadDeg: 14,
    speed: 640,
    damage: 14,
    pierce: 2,
    splash: 0,
    burn: 0,
    shieldMult: 2.6,
    armorPierce: false,
    knockback: 14,
    radius: 5,
    sfx: "plasma",
    desc: "7 plasma bolts: 2.6x bonus damage vs Energy Shields!",
  },
  {
    id: "chaingun",
    name: "DOOM Chaingun",
    tier: 2,
    tag: "RAPID",
    color: "#fbbf24",
    projColor: "#fde68a",
    pellets: 12,
    spreadDeg: 18,
    speed: 720,
    damage: 10,
    pierce: 1,
    splash: 0,
    burn: 0,
    shieldMult: 1.0,
    armorPierce: false,
    knockback: 16,
    radius: 3,
    sfx: "nail",
    desc: "12-bullet rotary shredder volley",
  },
  {
    id: "grenade",
    name: "Grenade Launcher",
    tier: 2,
    tag: "EXPL",
    color: "#a3e635",
    projColor: "#bef264",
    pellets: 2,
    spreadDeg: 18,
    speed: 370,
    damage: 42,
    pierce: 1,
    splash: 78,
    burn: 0,
    shieldMult: 1.2,
    armorPierce: false,
    knockback: 55,
    radius: 7,
    sfx: "boom",
    desc: "Twin explosive pineapples with 78px blast splash",
  },
  {
    id: "flamer",
    name: "Flame Belcher",
    tier: 2,
    tag: "BURN",
    color: "#ef4444",
    projColor: "#f87171",
    pellets: 8,
    spreadDeg: 34,
    speed: 390,
    damage: 12,
    pierce: 3,
    splash: 0,
    burn: 4.5,
    shieldMult: 1.0,
    armorPierce: false,
    knockback: 10,
    radius: 6,
    sfx: "flame",
    desc: "8 piercing fire jets that ignite demons for 4.5s DoT",
  },
  {
    id: "railgun",
    name: "Quake Railgun",
    tier: 2,
    tag: "PIERCE",
    color: "#a78bfa",
    projColor: "#c4b5fd",
    pellets: 1,
    spreadDeg: 0,
    speed: 1250,
    damage: 88,
    pierce: 9,
    splash: 0,
    burn: 0,
    shieldMult: 1.4,
    armorPierce: true,
    knockback: 36,
    radius: 5,
    sfx: "rail",
    desc: "Hyper-velocity piercing slug that ignores all armor",
  },

  // === 3-WORD DEVASTATORS / SUPERWEAPONS ===
  {
    id: "rocket",
    name: "Rocket Launcher",
    tier: 3,
    tag: "EXPL",
    color: "#fb7185",
    projColor: "#fda4af",
    pellets: 2,
    spreadDeg: 12,
    speed: 440,
    damage: 92,
    pierce: 1,
    splash: 120,
    burn: 2.0,
    shieldMult: 1.4,
    armorPierce: false,
    knockback: 90,
    radius: 8,
    sfx: "rocket",
    desc: "Twin heavy rockets: colossal 120px blast + burn + push",
  },
  {
    id: "thunderbolt",
    name: "Thunderbolt",
    tier: 3,
    tag: "SHIELD",
    color: "#22d3ee",
    projColor: "#67e8f9",
    pellets: 4,
    spreadDeg: 28,
    speed: 980,
    damage: 58,
    pierce: 5,
    splash: 55,
    burn: 0,
    shieldMult: 3.2,
    armorPierce: true,
    knockback: 26,
    radius: 5,
    sfx: "plasma",
    desc: "Quake lightning storm: 3.2x vs Shields + chain arcs!",
  },
  {
    id: "bfg9000",
    name: "BFG 9000",
    tier: 3,
    tag: "BFG",
    color: "#4ade80",
    projColor: "#86efac",
    pellets: 1,
    spreadDeg: 0,
    speed: 280,
    damage: 165,
    pierce: 6,
    splash: 165,
    burn: 3.0,
    shieldMult: 2.5,
    armorPierce: true,
    knockback: 110,
    radius: 14,
    sfx: "bfg",
    desc: "Giant green plasma orb: zaps nearby demons & obliterates!",
  },
];

// Punchy DOOM/Quake vocabulary for generating unique 1-3 word phrases
const WORD_POOL = [
  "rip", "tear", "doom", "hell", "gore", "slug", "buck", "volt", "burn", "ash",
  "iron", "fury", "rage", "bone", "fire", "bolt", "nuke", "frag", "quad", "rail",
  "lava", "fang", "claw", "grim", "vile", "void", "hex", "slag", "fuse", "bomb",
  "core", "beam", "arc", "zap", "shred", "blast", "crush", "purge", "smite", "scorch",
  "storm", "spark", "flare", "shell", "spike", "lance", "steel", "blood", "skull", "demon",
  "cyber", "titan", "chaos", "wrath", "inferno", "plasma", "rocket", "shatter", "thunder", "crimson",
];

const MODIFIERS = [
  { name: "Overcharged", apply: (w) => { w.damage = Math.round(w.damage * 1.28); } },
  { name: "Multi-Barrel", apply: (w) => { w.pellets += Math.max(1, Math.round(w.pellets * 0.35)); } },
  { name: "Tight Choke", apply: (w) => {
    if (w.spreadDeg === 0) {
      w.damage = Math.round(w.damage * 1.18);
      w.pierce += 1;
    } else {
      w.spreadDeg = Math.min(w.spreadDeg, Math.max(2, Math.round(w.spreadDeg * 0.65)));
      w.damage = Math.round(w.damage * 1.12);
    }
  } },
  { name: "Wide Spray", apply: (w) => { w.spreadDeg = Math.min(60, Math.round(w.spreadDeg * 1.4) + 6); w.pellets += 2; } },
  { name: "Hyper-Vel", apply: (w) => { w.speed = Math.round(w.speed * 1.32); w.pierce += 1; } },
  { name: "Volatile", apply: (w) => { w.splash = Math.max(55, Math.round(w.splash * 1.35)); } },
  { name: "Incendiary", apply: (w) => { w.burn = Math.max(3.5, w.burn + 2.5); } },
  { name: "Shield-Breaker", apply: (w) => { w.shieldMult = Number((w.shieldMult + 1.0).toFixed(1)); } },
];

export const PLAYER_UPGRADES = [
  {
    id: "dmg_up",
    title: "Weapon Mastery (+15% All Gun DMG)",
    desc: "Permanently increases damage of every gun you own or draft.",
    apply: (player) => { player.dmgMult += 0.15; },
  },
  {
    id: "crit_up",
    title: "Lethal Precision (+8% Crit Chance)",
    desc: "Critical hits deal 2.0x damage with golden burst feedback.",
    apply: (player) => { player.critChance = Math.min(0.75, player.critChance + 0.08); },
  },
  {
    id: "ammo_up",
    title: "Quad-Feed Loader (+1 Extra Projectile)",
    desc: "Every gun fires +1 bonus projectile per trigger!",
    apply: (player) => { player.bonusPellets += 1; },
  },
  {
    id: "shield_up",
    title: "Praetor Shield Core (+25 Max Shield & +35% Regen)",
    desc: "Raises shield cap, boosts recharge speed, and restores full shield.",
    apply: (player) => {
      player.maxShield += 25;
      player.shield = player.maxShield;
      player.shieldRegen += 3.5;
    },
  },
  {
    id: "hp_up",
    title: "Argent Vitality (+25 Max HP & +40 Heal)",
    desc: "Increases maximum health and patches up battle wounds.",
    apply: (player) => {
      player.maxHp += 25;
      player.hp = Math.min(player.maxHp, player.hp + 40);
    },
  },
];

function randInt(n) {
  return Math.floor(Math.random() * n);
}

/**
 * Roll a unique 1-3 word phrase whose words don't collide identically with any owned/drafted gun.
 * Also avoids reusing a 1-word gun's exact word inside a multi-word gun so single-word guns
 * never accidentally steal words from multi-word guns!
 */
export function rollUniquePhrase(wordCount, existingGuns) {
  const singleWords = new Set();
  const usedSignatures = new Set();
  for (const g of existingGuns) {
    if (g.words.length === 1) singleWords.add(g.words[0]);
    usedSignatures.add([...g.words].sort().join(" "));
  }

  for (let tries = 0; tries < 120; tries++) {
    const picked = [];
    while (picked.length < wordCount) {
      const w = WORD_POOL[randInt(WORD_POOL.length)];
      if (picked.includes(w)) continue;
      if (wordCount > 1 && singleWords.has(w)) continue;
      if (wordCount === 1 && singleWords.has(w)) continue;
      // Avoid 1-word gun taking a word already used in an existing multi-word gun
      if (wordCount === 1) {
        let inMulti = false;
        for (const g of existingGuns) {
          if (g.words.length > 1 && g.words.includes(w)) { inMulti = true; break; }
        }
        if (inMulti) continue;
      }
      picked.push(w);
    }
    const sig = [...picked].sort().join(" ");
    if (!usedSignatures.has(sig)) return picked;
  }

  // Deterministic fallback (also avoids 1-word colliding with multi-word phrases)
  const multiWords = new Set();
  for (const g of existingGuns) {
    if (g.words.length > 1) for (const gw of g.words) multiWords.add(gw);
  }
  const fallback = [];
  for (const w of WORD_POOL) {
    if (singleWords.has(w) || fallback.includes(w)) continue;
    if (wordCount === 1 && multiWords.has(w)) continue;
    fallback.push(w);
    if (fallback.length === wordCount) break;
  }
  return fallback;
}

export function createStarterWeapons() {
  const pistol = { ...WEAPON_DEFS[0], words: ["shot"], modName: "" };
  const shotgun = { ...WEAPON_DEFS[1], words: ["buck"], modName: "" };
  const plasma = { ...WEAPON_DEFS[5], words: ["plasma", "bolt"], modName: "" };
  return [pistol, shotgun, plasma];
}

export function rollRandomGun(existingGuns, wave) {
  // Weight higher-tier guns slightly more as waves progress
  const candidates = WEAPON_DEFS.filter((d) => {
    if (wave <= 1 && d.tier === 3) return Math.random() < 0.35;
    return true;
  });

  // Prefer unowned gun types 75% of the time
  const ownedIds = new Set(existingGuns.map((g) => g.id));
  const unowned = candidates.filter((c) => !ownedIds.has(c.id));
  const pool = unowned.length > 0 && Math.random() < 0.78 ? unowned : candidates;
  const base = pool[randInt(pool.length)];

  const gun = { ...base, modName: "" };
  // Apply 1 random modifier (and a 2nd on wave >= 3 occasionally)
  const mod = MODIFIERS[randInt(MODIFIERS.length)];
  mod.apply(gun);
  gun.modName = mod.name;
  gun.displayName = `${mod.name} ${gun.name}`;
  gun.words = rollUniquePhrase(gun.tier, existingGuns);
  return gun;
}

export function buildLevelUpChoices(ownedGuns, wave) {
  const choices = [];
  const tempGuns = [...ownedGuns];

  // Choice 1: New randomized DOOM/Quake gun (if under cap), else a Player Stat upgrade
  if (ownedGuns.length < MAX_OWNED_WEAPONS) {
    const gun = rollRandomGun(tempGuns, wave);
    tempGuns.push(gun);
    choices.push({ type: "gun", gun });
  } else {
    const up = PLAYER_UPGRADES[randInt(PLAYER_UPGRADES.length)];
    choices.push({ type: "stat", upgrade: up });
  }

  // Choice 2: Second randomized gun OR distinct Player Attribute upgrade
  if (ownedGuns.length < MAX_OWNED_WEAPONS && Math.random() < 0.55) {
    const gun = rollRandomGun(tempGuns, wave);
    tempGuns.push(gun);
    choices.push({ type: "gun", gun });
  } else {
    const usedIds = new Set(choices.filter((c) => c.type === "stat").map((c) => c.upgrade.id));
    const avail = PLAYER_UPGRADES.filter((u) => !usedIds.has(u.id));
    choices.push({ type: "stat", upgrade: avail[randInt(avail.length)] });
  }

  // Choice 3: Guaranteed distinct Player Attribute upgrade
  const usedStatIds = new Set(choices.filter((c) => c.type === "stat").map((c) => c.upgrade.id));
  const availStats = PLAYER_UPGRADES.filter((u) => !usedStatIds.has(u.id));
  const statPick = availStats[randInt(availStats.length)];
  choices.push({ type: "stat", upgrade: statPick });

  return choices;
}
