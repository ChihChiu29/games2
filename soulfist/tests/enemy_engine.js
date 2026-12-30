/* ============================================================================
 * SOUL FIST — Reusable Enemy Engine & Archetype Registry (tests/enemy_engine.js)
 * Single source of truth for all enemy specs, strict poise-only stagger/launch
 * rules, 3-phase attack state machine (windup -> active -> recover), physics,
 * and rendering across test_enemies.html, test_level1.html, and future arenas.
 * ============================================================================ */
(function (root) {
  'use strict';

  const SPECS = {
    EN_VEND_MIMIC: {
      name: 'VENDING-MACHINE MIMIC', shortName: 'VEND MIMIC', tier: 'WILD AREA-1 MOB',
      hp: 130, poise: 65, spd: 0.95, dmg: 14, radius: 13, atkRange: 95, scale: 1.0,
      isRanged: true, disguise: true,
      note: 'Ambush disguise -> wakes when you approach! Fires explosive soda cans at range and lunging chomp up close.'
    },
    EN_NEON_BRUISER: {
      name: 'NEON SIGN-SWINGER', shortName: 'NEON SWINGER', tier: 'WILD AREA-1 MOB',
      hp: 145, poise: 70, spd: 1.05, dmg: 17, radius: 13, atkRange: 62, scale: 1.0,
      isRanged: false, weapon: true,
      note: 'Long-reach kanji neon-sign polearm (56px hitbox) with sweeping swing and sparking ground slam.'
    },
    EN_DUMPSTER_HULK: {
      name: 'DUMPSTER-TOSS HULK', shortName: 'DUMP HULK', tier: 'WILD AREA-1 MOB',
      hp: 210, poise: 140, spd: 0.80, dmg: 22, radius: 16, atkRange: 108, scale: 1.05,
      isRanged: true, heavy: true,
      note: 'High-poise brute! Hurls jumpable rolling dumpsters from mid-range or charges with a shoulder ram up close.'
    },
    EN_RAMEN_PYRO: {
      name: 'RAMEN-CART PYRO', shortName: 'RAMEN PYRO', tier: 'WILD AREA-1 MOB',
      hp: 150, poise: 80, spd: 0.88, dmg: 16, radius: 15, atkRange: 76, scale: 1.0,
      isRanged: false, dropsRamen: true,
      note: 'Wok-burner flamethrower cone (64px) + ladle bash. Defeating him drops a +40 HP Healing Ramen Bowl!'
    },
    ENEMY_SHINOBI: {
      name: 'CRIMSON SHINOBI', shortName: 'SHINOBI', tier: 'CORE MOB',
      hp: 115, poise: 45, spd: 1.48, dmg: 13, radius: 11, atkRange: 88, scale: 1.0,
      isRanged: true,
      note: 'Fast fragile skirmisher: flips & throws kunai from afar, or dives in with a fast lunging slash.'
    },
    ENEMY_BULWARK: {
      name: 'IRON BULWARK', shortName: 'BULWARK', tier: 'CORE MOB',
      hp: 190, poise: 130, spd: 0.78, dmg: 18, radius: 14, atkRange: 44, scale: 1.05,
      isRanged: false, shield: true,
      note: 'Front riot-shield blocks 65% of low-poise frontal hits! Flank behind him (Step-Cut / Dusk Moon) or break with heavy skills.'
    },
    ELITE_ONI: {
      name: 'ONI JUGGERNAUT', shortName: 'ONI ELITE', tier: 'ELITE',
      hp: 600, poise: 450, spd: 0.96, dmg: 32, radius: 22, atkRange: 84, scale: 1.32,
      isRanged: false, isElite: true,
      note: 'Towering 1.32x Elite! Massive poise bar — never flinches or launches until broken! Alternates armored bull-charge & tremor shockwave; enrages at 50% HP.'
    },
    ELITE_IRON_GIRDER: {
      name: 'TETSUO — IRON GIRDER', shortName: 'IRON GIRDER', tier: 'AREA-1 ELITE',
      hp: 580, poise: 400, spd: 0.92, dmg: 30, radius: 20, atkRange: 82, scale: 1.25,
      isRanged: false, isElite: true,
      note: 'Towering 1.25x Freight-Deck Elite! Huge steel I-Beam overhead slam unleashes a jumpable tremor shockwave, or lowers the girder for an armored battering-ram charge!'
    },
    BOSS_KUROGANE: {
      name: 'SHOGUN KUROGANE', shortName: 'BOSS KUROGANE', tier: 'BOSS (LEGACY)',
      hp: 1100, poise: 660, spd: 1.04, dmg: 36, radius: 24, atkRange: 98, scale: 1.60,
      isRanged: false, isBoss: true,
      note: 'Towering 1.6x Armored Shogun Boss! Massive 94px odachi cleave, blazing lunge thrust, and Phase-2 crimson shockwave roar at 50% HP.'
    },
    BOSS_KAZUCHI: {
      name: 'KAZUCHI, THUNDER-DRUMMER', shortName: 'BOSS KAZUCHI', tier: 'AREA-1 BOSS',
      hp: 1200, poise: 720, spd: 1.08, dmg: 38, radius: 25, atkRange: 104, scale: 1.60,
      isRanged: false, isBoss: true,
      note: 'Towering 1.6x Cyber-Raijin Boss! Hit cyan Thunder-Orbs to REFLECT them back for massive poise break! Jump over shockwave slams. Phase 2 unleashes 3-Orb volleys & Neon-Glaive!'
    },
  };

  function createEnemy(kind, x, y, opts) {
    const o = opts || {};
    const def = SPECS[kind] || SPECS.EN_NEON_BRUISER;
    const allowDisguise = o.allowDisguise !== undefined ? o.allowDisguise : true;
    return {
      kind: SPECS[kind] ? kind : 'EN_NEON_BRUISER',
      name: o.shortName ? def.shortName : def.name,
      x, y, z: 0, vx: 0, vy: 0, vz: 0,
      face: o.face !== undefined ? o.face : -1,
      hp: def.hp, maxHp: def.hp,
      poise: def.poise, maxPoise: def.poise,
      poiseBroken: false,
      spd: def.spd, dmg: def.dmg, radius: def.radius, atkRange: def.atkRange,
      scale: def.scale || 1.0,
      state: (def.disguise && allowDisguise) ? 'disguise' : 'idle',
      pose: 'idle', stateT: 0,
      cd: o.cd !== undefined ? o.cd : 28,
      atkKind: 'primary', hitPlayer: false, flash: 0,
      enraged: false, phase2: false, dead: false, deadT: 0,
      isElite: !!def.isElite, isBoss: !!def.isBoss,
      dropsRamen: !!def.dropsRamen, shield: !!def.shield
    };
  }

  function getAttackReach(en) {
    if (en.kind === 'BOSS_KAZUCHI') return 98;
    if (en.kind === 'BOSS_KUROGANE') return 94;
    if (en.kind === 'ELITE_ONI') return 78;
    if (en.kind === 'ELITE_IRON_GIRDER') return 76;
    if (en.kind === 'EN_RAMEN_PYRO') return 64;
    if (en.kind === 'EN_NEON_BRUISER') return 56;
    if (en.kind === 'EN_DUMPSTER_HULK') return 54;
    return 44;
  }

  // Strict poise check for pulls/vortexes/knockups across ALL enemies
  function canDisplace(en) {
    return !!(en && !en.dead && !en.isBoss && (en.poise <= 0 || en.poiseBroken));
  }

  function chooseAttack(en, dx) {
    en.state = 'atk_windup';
    en.stateT = en.isBoss ? 24 : 20;
    if (en.kind === 'BOSS_KAZUCHI') {
      const r = Math.random();
      en.atkKind = (en.phase2 && r < 0.45) ? 'glaive' : (r < 0.72 ? 'slam' : 'roar');
      en.pose = en.atkKind === 'roar' ? 'roar' : 'windup';
    } else if (en.kind === 'BOSS_KUROGANE') {
      const r = Math.random();
      en.atkKind = r < 0.45 ? 'slash' : (r < 0.80 ? 'thrust' : 'roar');
      en.pose = en.atkKind === 'roar' ? 'roar' : 'windup';
    } else if (en.kind === 'EN_VEND_MIMIC') {
      en.atkKind = Math.abs(dx) > 48 ? 'shoot' : 'chomp';
      en.pose = en.atkKind === 'shoot' ? 'windup' : 'crouch';
    } else if (en.kind === 'EN_NEON_BRUISER') {
      en.atkKind = Math.random() < 0.5 ? 'swing' : 'slam';
      en.pose = en.atkKind === 'slam' ? 'lift' : 'windup';
    } else if (en.kind === 'EN_DUMPSTER_HULK') {
      en.atkKind = Math.abs(dx) > 52 ? 'toss' : 'ram';
      en.pose = en.atkKind === 'toss' ? 'lift' : 'windup';
    } else if (en.kind === 'EN_RAMEN_PYRO') {
      en.atkKind = Math.abs(dx) > 36 ? 'flame' : 'ladle';
      en.pose = en.atkKind === 'flame' ? 'windup' : 'ladle_up';
    } else if (en.kind === 'ELITE_ONI') {
      en.atkKind = Math.abs(dx) > 48 ? 'charge' : 'slam';
      en.pose = en.atkKind === 'charge' ? 'crouch' : 'windup';
    } else if (en.kind === 'ELITE_IRON_GIRDER') {
      en.atkKind = Math.abs(dx) > 54 ? 'charge' : 'slam';
      en.pose = 'windup';
    } else if (en.kind === 'ENEMY_SHINOBI') {
      en.atkKind = Math.abs(dx) > 46 ? 'throw' : 'slash';
      en.pose = en.atkKind === 'throw' ? 'flip' : 'dive';
    } else {
      en.atkKind = 'slam'; en.pose = 'windup';
    }
  }

  /**
   * Canonical hit & strict poise-integrity handler for ALL enemies & ALL moves.
   * IRONCLAD RULE: While en.poise > 0, NO move (including Kuro's Oni Blaze,
   * Shion's Swallow Return, Kai's Rising Dragon, or J3) can EVER knock up
   * (en.vz), stagger (en.state = 'hurt'), or interrupt the enemy.
   * Once en.poise hits 0, en.poise stays 0 (poiseBroken = true) for the entire
   * stagger/juggle window and only refills after landing & recovering.
   */
  function applyHit(en, dmg, poiseDmg, kbX, launchVz, env) {
    if (!en || en.dead) return;
    const player = env.player;
    const vfxPal = env.vfxPal || 'VIOLET';
    const aiMode = env.aiMode || 'active';

    if (en.state === 'disguise') en.state = 'idle';

    const hittingFront = (player.x < en.x && en.face === -1) || (player.x > en.x && en.face === 1);
    if (en.shield && hittingFront && poiseDmg < 50) {
      dmg = Math.max(4, Math.round(dmg * 0.35));
      env.spawnFloat(en.x, en.y - 36, 'GUARD', '#9cf');
    }

    const wasBroken = en.poise <= 0 || en.poiseBroken;
    en.hp -= dmg;
    en.poise = Math.max(0, en.poise - poiseDmg);
    en.flash = 7;

    player.chi = Math.min(player.maxChi, player.chi + 5);
    player.ult = Math.min(player.maxUlt, player.ult + 6);
    player.comboCount++;
    player.comboTimer = 95;
    env.setHitstop(en.isBoss || en.isElite ? 4 : 3);
    env.setShake(5, en.isBoss ? 3 : 2);
    env.spawnBurst(en.x, en.y - 20, vfxPal, 5);
    env.spawnFloat(en.x, en.y - 38, String(dmg), en.poise <= 0 ? '#ffea70' : '#fff');

    if (aiMode === 'dummy' && en.hp <= 1) {
      en.hp = en.maxHp;
      en.poise = en.maxPoise;
      en.poiseBroken = false;
      env.spawnFloat(en.x, en.y - 52, 'DUMMY REFILL', '#7ce8ff');
      return;
    }

    if (en.hp <= 0) {
      en.hp = 0; en.dead = true; en.deadT = 55; en.state = 'down'; en.pose = 'down';
      en.poise = 0; en.poiseBroken = true;
      en.vx = kbX * 1.3; en.vz = 3.2;
      if (en.dropsRamen && env.pickups) {
        env.pickups.push({ kind: 'ramen', x: en.x, y: en.y, t: 600 });
        env.spawnFloat(en.x, en.y - 48, 'HEAL RAMEN!', '#88ff98');
      }
      if (env.onEnemyDefeated) env.onEnemyDefeated(en);
      return;
    }

    if (en.isBoss && !en.phase2 && en.hp <= en.maxHp * 0.5) {
      en.phase2 = true; en.poise = en.maxPoise; en.poiseBroken = false;
      en.state = 'roar'; en.pose = 'roar'; en.stateT = 36; en.z = 0; en.vz = 0;
      if (env.onBossPhase2) env.onBossPhase2(en);
      env.setShake(14, 4);
      env.spawnBurst(en.x, en.y - 28, 'CYAN', 12);
      return;
    }

    if (en.isElite && !en.enraged && en.hp <= en.maxHp * 0.5) {
      en.enraged = true; en.poise = en.maxPoise; en.poiseBroken = false;
      en.state = 'roar'; en.pose = 'roar'; en.stateT = 32; en.z = 0; en.vz = 0;
      env.spawnFloat(en.x, en.y - 52, 'ENRAGED!', '#ff6840');
      return;
    }

    // STRICT POISE INTEGRITY: ZERO knockup, ZERO stagger, ZERO interrupt while poise > 0!
    if (en.poise <= 0) {
      en.poise = 0;
      en.poiseBroken = true;
      en.state = 'hurt';
      en.pose = 'hurt';
      en.stateT = en.isBoss ? 28 : (en.isElite ? 32 : 34);
      en.vx = kbX * (en.isBoss ? 0.65 : 1.0);
      if (launchVz > 0 && !en.isBoss) en.vz = launchVz;
      if (!wasBroken) {
        env.setHitstop(en.isBoss || en.isElite ? 7 : 5);
        env.setShake(8, en.isBoss ? 4 : 3);
        env.spawnBurst(en.x, en.y - 24, 'GOLD', 10);
        env.spawnFloat(en.x, en.y - 54, 'POISE BREAK!', '#ffea70');
      }
    } else if (!en.isBoss && !en.isElite) {
      // Grounded spatial nudge only while poised — NEVER sets vz or cancels pose/attack!
      en.vx += kbX * 0.14;
    }
  }

  function updateAll(enemies, player, env) {
    const aiMode = env.aiMode || 'active';
    const tick = env.tick || 0;
    const projectiles = env.projectiles;

    for (const en of enemies) {
      if (en.flash > 0) en.flash--;
      if (en.z > 0 || en.vz !== 0) {
        en.z += en.vz; en.vz -= 0.28;
        if (en.z <= 0) { en.z = 0; en.vz = 0; }
      }
      if (en.dead) { en.x += en.vx; en.vx *= 0.88; en.deadT--; continue; }

      const dx = player.x - en.x;
      const dy = player.y - en.y;
      const dist = Math.hypot(dx, dy);

      if (aiMode === 'dummy') {
        en.x += en.vx; en.vx *= 0.84;
        en.face = dx >= 0 ? 1 : -1;
        if (en.state === 'hurt') {
          en.stateT--;
          if (en.stateT <= 0 && en.z <= 0) {
            en.state = 'idle';
            if (en.poiseBroken) { en.poise = en.maxPoise; en.poiseBroken = false; }
          }
        } else {
          en.pose = env.lockedDummyPose || 'idle';
        }
        env.clampEnemy(en);
        continue;
      }

      if (en.state === 'disguise') {
        en.pose = 'idle';
        if (dist < 90) {
          en.state = 'idle';
          env.spawnFloat(en.x, en.y - 44, 'MIMIC AMBUSH!', '#ffea70');
          env.spawnBurst(en.x, en.y - 18, 'CYAN', 6);
        }
        continue;
      }

      if (en.state === 'hurt' || en.state === 'roar') {
        en.x += en.vx; en.vx *= 0.84;
        en.stateT--;
        // Only exit hurt and refill poise once grounded AND stagger timer finishes
        if (en.stateT <= 0 && (en.state !== 'hurt' || en.z <= 0)) {
          if (en.state === 'hurt' && en.poiseBroken) {
            en.poise = en.maxPoise;
            en.poiseBroken = false;
          }
          en.state = 'idle';
        }
        env.clampEnemy(en);
        continue;
      }

      if (en.state === 'atk_windup') {
        en.stateT--;
        if (en.stateT <= 0) {
          en.state = 'atk_active'; en.hitPlayer = false;
          en.stateT = en.isBoss ? 24 : (en.isElite ? 22 : 20);
          if (en.kind === 'EN_VEND_MIMIC') {
            if (en.atkKind === 'shoot') {
              en.pose = 'shoot';
              projectiles.push({ from: 'enemy', kind: 'can', x: en.x + en.face * 18, y: en.y - 16, vx: en.face * 3.1, vy: 0, dmg: 14, radius: 9, pal: 'GOLD', t: 75 });
            } else { en.pose = 'chomp'; en.vx = en.face * 3.2; }
          } else if (en.kind === 'EN_NEON_BRUISER') {
            en.pose = en.atkKind === 'slam' ? 'slam' : 'swing';
            if (en.atkKind === 'slam') env.spawnBurst(en.x + en.face * 24, en.y - 6, 'CYAN', 6);
          } else if (en.kind === 'EN_DUMPSTER_HULK') {
            if (en.atkKind === 'toss') {
              en.pose = 'toss';
              projectiles.push({ from: 'enemy', kind: 'dumpster', x: en.x + en.face * 22, y: en.y - 12, vx: en.face * 2.7, vy: 0, dmg: 22, radius: 15, pal: 'GOLD', t: 90, jumpable: true });
            } else { en.pose = 'ram'; en.vx = en.face * 4.0; env.spawnBurst(en.x - en.face * 12, en.y - 4, 'GOLD', 5); }
          } else if (en.kind === 'EN_RAMEN_PYRO') {
            en.pose = en.atkKind === 'flame' ? 'flame' : 'ladle';
          } else if (en.kind === 'ENEMY_SHINOBI') {
            en.pose = en.atkKind === 'throw' ? 'throw' : 'slash';
            if (en.atkKind === 'throw') projectiles.push({ from: 'enemy', kind: 'kunai', x: en.x + en.face * 14, y: en.y - 18, vx: en.face * 3.8, vy: 0, dmg: 12, radius: 7, pal: 'GOLD', t: 65 });
            else en.vx = en.face * 2.8;
          } else if (en.kind === 'ENEMY_BULWARK') {
            en.pose = 'slam'; en.vx = en.face * 2.0;
          } else if (en.kind === 'ELITE_ONI') {
            en.pose = en.atkKind === 'charge' ? 'charge' : 'slam';
            if (en.atkKind === 'charge') en.vx = en.face * 4.4;
            else {
              env.setShake(12, 4); env.spawnBurst(en.x + en.face * 26, en.y - 6, 'GOLD', 10);
              projectiles.push({ from: 'enemy', kind: 'shockwave', x: en.x + en.face * 26, y: en.y - 6, vx: en.face * 2.9, vy: 0, dmg: 26, radius: 15, pal: 'GOLD', t: 65, jumpable: true });
            }
          } else if (en.kind === 'ELITE_IRON_GIRDER') {
            en.pose = en.atkKind === 'charge' ? 'charge' : 'slam';
            if (en.atkKind === 'charge') {
              en.vx = en.face * 4.6;
              env.spawnBurst(en.x - en.face * 14, en.y - 4, 'GOLD', 6);
            } else {
              env.setShake(13, 4); env.spawnBurst(en.x + en.face * 28, en.y - 6, 'ORANGE', 10);
              projectiles.push({ from: 'enemy', kind: 'shockwave', x: en.x + en.face * 28, y: en.y - 6, vx: en.face * 3.1, vy: 0, dmg: 28, radius: 16, pal: 'PROPS16', t: 70, jumpable: true });
            }
          } else if (en.kind === 'BOSS_KUROGANE') {
            if (en.atkKind === 'thrust') {
              en.pose = 'thrust'; en.vx = en.face * 4.8; env.setShake(8, 3);
            } else if (en.atkKind === 'roar') {
              en.pose = 'roar'; env.setShake(14, 5);
              projectiles.push({ from: 'enemy', kind: 'shockwave', x: en.x + en.face * 28, y: en.y - 10, vx: en.face * 3.3, vy: 0, dmg: 30, radius: 16, pal: 'CRIMSON', t: 80, jumpable: true });
              if (en.phase2) projectiles.push({ from: 'enemy', kind: 'shockwave', x: en.x + en.face * 28, y: en.y - 26, vx: en.face * 3.8, vy: 0, dmg: 26, radius: 14, pal: 'GOLD', t: 75 });
            } else {
              en.pose = 'slash'; en.vx = en.face * 2.8; env.setShake(9, 4);
            }
          } else if (en.kind === 'BOSS_KAZUCHI') {
            if (en.atkKind === 'roar') {
              en.pose = 'roar'; env.setShake(8, 3);
              projectiles.push({ from: 'enemy', kind: 'thunder_orb', x: en.x + en.face * 24, y: en.y - 30, vx: en.face * 2.8, vy: -0.28, dmg: 26, radius: 12, pal: 'CYAN', t: 105, reflectable: true });
              projectiles.push({ from: 'enemy', kind: 'thunder_orb', x: en.x + en.face * 24, y: en.y - 16, vx: en.face * 2.8, vy: 0.28, dmg: 26, radius: 12, pal: 'CYAN', t: 105, reflectable: true });
              if (en.phase2) projectiles.push({ from: 'enemy', kind: 'thunder_orb', x: en.x + en.face * 26, y: en.y - 22, vx: en.face * 3.2, vy: 0, dmg: 28, radius: 13, pal: 'CYAN', t: 105, reflectable: true });
            } else if (en.atkKind === 'glaive') {
              en.pose = 'glaive'; en.vx = en.face * 4.2; env.setShake(10, 4);
            } else {
              en.pose = 'slam'; env.setShake(14, 5);
              projectiles.push({ from: 'enemy', kind: 'shockwave', x: en.x + en.face * 30, y: en.y - 6, vx: en.face * 3.4, vy: 0, dmg: 30, radius: 16, pal: 'CYAN', t: 75, jumpable: true });
              if (en.phase2) projectiles.push({ from: 'enemy', kind: 'shockwave', x: en.x - en.face * 22, y: en.y - 6, vx: -en.face * 2.8, vy: 0, dmg: 24, radius: 14, pal: 'CYAN', t: 60, jumpable: true });
            }
          }
        }
        continue;
      }

      if (en.state === 'atk_active') {
        en.x += en.vx; en.vx *= 0.88;
        en.stateT--;
        const reach = getAttackReach(en);
        if (!en.hitPlayer && Math.abs(player.y - en.y) < (en.isBoss ? 24 : 18) &&
            (player.x - en.x) * en.face > -10 && (player.x - en.x) * en.face < reach &&
            player.z < (en.isBoss ? 24 : 18)) {
          en.hitPlayer = true;
          env.applyHitToPlayer(en.dmg, en.face * (en.isBoss ? 3.8 : 2.8));
        }
        if (en.stateT <= 0) {
          // Dedicated follow-through recovery phase so attacks never cut off abruptly
          en.state = 'atk_recover';
          en.stateT = en.isBoss ? 18 : (en.isElite ? 16 : 14);
        }
        env.clampEnemy(en);
        continue;
      }

      if (en.state === 'atk_recover') {
        en.x += en.vx; en.vx *= 0.80;
        en.stateT--;
        if (en.stateT <= 0) {
          en.state = 'idle';
          en.cd = aiMode === 'atk_loop' ? 20 : (en.isBoss ? (en.phase2 ? 24 : 32) : 44);
        }
        env.clampEnemy(en);
        continue;
      }

      en.face = dx >= 0 ? 1 : -1;
      if (en.cd > 0) en.cd--;
      if (aiMode === 'atk_loop') {
        en.pose = 'idle';
        if (en.cd <= 0) chooseAttack(en, dx);
      } else {
        const desiredDist = en.atkRange * 0.82;
        if (Math.abs(dx) > desiredDist || Math.abs(dy) > 14) {
          if (en.kind === 'ELITE_IRON_GIRDER') {
            en.pose = ((tick >> 3) & 1) ? 'walk1' : 'walk2';
          } else {
            en.pose = (tick >> 3) & 1 ? 'walk' : 'idle';
          }
          en.x += Math.sign(dx) * en.spd;
          en.y += Math.sign(dy) * (en.spd * 0.65);
        } else {
          en.pose = 'idle';
          if (en.cd <= 0) chooseAttack(en, dx);
        }
      }
      env.clampEnemy(en);
    }
  }

  function drawEnemy(ctx, en, env) {
    const spr = env.enemySprites[en.kind];
    if (!spr) return;
    const pData = spr.poses[en.pose] || spr.poses.idle;
    const ex = Math.round(en.x - env.ox);
    const ey = Math.round(en.y - env.oy);
    const s = en.scale || 1.0;
    const tick = env.tick || 0;

    // Boss/Elite flashing danger telegraph during windup
    if ((en.isBoss || en.isElite) && en.state === 'atk_windup') {
      const r = getAttackReach(en);
      ctx.fillStyle = ((tick >> 2) & 1) ? 'rgba(255,55,70,0.34)' : 'rgba(255,210,60,0.22)';
      ctx.fillRect(en.face > 0 ? ex : ex - r, ey - 10, r, 16);
    }

    // Ground shadow
    ctx.fillStyle = en.isBoss ? 'rgba(0,0,0,0.62)' : 'rgba(0,0,0,0.45)';
    const shW = Math.round(en.radius * 1.9);
    ctx.fillRect(ex - Math.floor(shW / 2), ey - 2, shW, en.isBoss ? 6 : 4);

    const pal = en.flash > 0 ? env.flashPal : spr.palette16;
    const flip = en.face < 0;
    const sc = env.getSpriteCanvas(pData.rows, pal, flip, 'E_' + en.kind + '_' + en.pose + (en.flash > 0 ? 'W' : ''));
    const dw = Math.round(sc.width * s);
    const dh = Math.round(sc.height * s);
    const rawAx = flip ? (sc.width - (pData.anchor_x || Math.floor(sc.width / 2))) : (pData.anchor_x || Math.floor(sc.width / 2));
    const ax = Math.round(rawAx * s);
    if (en.dead && (tick & 2)) ctx.globalAlpha = 0.45;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sc, 0, 0, sc.width, sc.height, Math.round(ex - ax), Math.round(ey - dh - en.z), dw, dh);
    ctx.globalAlpha = 1;

    // Overhead HP & Poise bar for non-bosses (Boss uses bottom HUD bar)
    if (!en.dead && !en.isBoss) {
      const bw = en.isElite ? 44 : 26;
      const bx = ex - Math.floor(bw / 2);
      ctx.fillStyle = '#071820';
      ctx.fillRect(bx - 1, ey - dh - 10, bw + 2, 8);
      ctx.fillStyle = en.isElite ? '#ff7030' : '#e03848';
      ctx.fillRect(bx, ey - dh - 9, Math.round(bw * (en.hp / en.maxHp)), 3);
      if (en.poise <= 0 || en.poiseBroken) {
        // Flashing red empty poise track while broken/juggleable
        ctx.fillStyle = ((tick >> 2) & 1) ? '#ff4060' : '#3a1018';
        ctx.fillRect(bx, ey - dh - 5, bw, 2);
      } else {
        ctx.fillStyle = '#ffea70';
        ctx.fillRect(bx, ey - dh - 5, Math.round(bw * (en.poise / en.maxPoise)), 2);
      }
    }

    if (env.showHitboxes && !en.dead) {
      ctx.strokeStyle = '#ff5868';
      ctx.strokeRect(ex - en.radius, ey - 6, en.radius * 2, 10);
      if (en.state === 'atk_active' || en.state === 'atk_windup') {
        const r = getAttackReach(en);
        ctx.strokeStyle = en.state === 'atk_active' ? '#ffea70' : 'rgba(255,234,112,0.45)';
        ctx.strokeRect(en.face > 0 ? ex : ex - r, ey - 26, r, 24);
      }
    }
  }

  // Shared 16-color pixel-art renderer for ALL enemy projectiles (zero fake fillRect boxes!)
  function drawProjectile(ctx, p, env) {
    const px = Math.round(p.x - env.ox);
    const py = Math.round(p.y - env.oy);
    const tick = env.tick || 0;
    const flip = (p.vx || 0) < 0;
    const drawVfx = env.drawVfxSprite;
    if (!drawVfx) return false;

    if (p.kind === 'dumpster') {
      const sprName = ((tick >> 2) & 1) ? 'en_dumpster_1' : 'en_dumpster_0';
      // Ground shadow under tumbling dumpster
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(px - 11, py + 8, 22, 4);
      drawVfx(sprName, px, py - 2, 'PROPS16', flip, 1.0);
      return true;
    }
    if (p.kind === 'can') {
      drawVfx('en_soda_can', px, py, 'PROPS16', flip, 1.0);
      return true;
    }
    if (p.kind === 'kunai') {
      drawVfx('en_kunai', px, py, 'PROPS16', flip, 1.0);
      return true;
    }
    if (p.kind === 'thunder_orb') {
      const sc = 0.92 + 0.12 * Math.sin(tick * 0.45);
      drawVfx('en_thunder_orb', px, py, 'PROPS16', flip, sc);
      return true;
    }
    if (p.kind === 'shockwave') {
      drawVfx('en_tremor_wave', px, py - 4, 'PROPS16', flip, 1.0);
      return true;
    }
    if (p.kind === 'oil_flame') {
      drawVfx('en_oil_flame', px, py - 4, 'PROPS16', ((tick >> 2) & 1) === 1, 1.0);
      return true;
    }
    return false;
  }

  function drawPickup(ctx, pk, env) {
    const px = Math.round(pk.x - env.ox);
    const py = Math.round(pk.y - env.oy);
    const bob = Math.round(Math.sin((env.tick || 0) * 0.15) * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.fillRect(px - 8, py + 2, 16, 4);
    if (env.drawVfxSprite) {
      env.drawVfxSprite('en_ramen_bowl', px, py - 7 + bob, 'PROPS16', false, 1.0);
    }
  }

  const api = {
    SPECS,
    ORDER: Object.keys(SPECS),
    createEnemy,
    getAttackReach,
    canDisplace,
    chooseAttack,
    applyHit,
    updateAll,
    drawEnemy,
    drawProjectile,
    drawPickup
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.SoulfistEnemyEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
