/* ============================================================================
 * SOUL FIST — Shared Player Roster, Skills & Combat Loop (tests/combat_engine.js)
 * Single source of truth for:
 *   - 3-Fighter Roster (CHAR_KURO, CHAR_SHION, CHAR_KAI)
 *   - Full Arcade Motion Input Buffer (dfJ, duJ, ffJ, dfdfJ — ZERO fdfJ!)
 *   - 3-hit R1 combo + 17f post-J3 pause + 0f skill-cancel + Air J
 *   - All 12 signature skills & Ultimates + Thunder-Orb reflection
 *   - Unified per-frame combat & FX update loop delegating enemies to EnemyEngine
 * ============================================================================ */
(function (root) {
  'use strict';

  const PLAYABLE_IDS = ['CHAR_KURO', 'CHAR_SHION', 'CHAR_KAI'];

  function buildFighters(ANIMS) {
    return {
      CHAR_KURO: {
        name: 'KUROGAMI', accent: '#f8b8ff', accentDark: '#b030e8', vfxPal: 'VIOLET',
        walkSpd: 1.74, jumpVz: 4.95, grav: 0.28, weaponBonusReach: 0,
        r1: ['kuro_r1_rake', 'kuro_r1_backclaw', 'kuro_r1_xrend'],
        air: 'kuro_air_claw',
        idleFrame: () => ANIMS['kuro_r1_rake'].frames[ANIMS['kuro_r1_rake'].frames.length - 1],
        airFrame: () => ANIMS['kuro_air_claw'] ? ANIMS['kuro_air_claw'].frames[0] : ANIMS['kuro_r1_rake'].frames[0],
        walkFrames: () => ANIMS['kuro_run'] ? ANIMS['kuro_run'].frames : [ANIMS['kuro_r1_rake'].frames[ANIMS['kuro_r1_rake'].frames.length - 1]],
        skills: [
          { id: 'dark_crescent', motion: 'df',   motionTxt: '↓→+J',   label: 'DARK CRESCENT', anim: 'kuro_sig_dark_hook', chi: 20, type: 'dark_crescent' },
          { id: 'oni_blaze',     motion: 'du',   motionTxt: '↓↑+J',   label: 'ONI BLAZE',     anim: 'kuro_sig_oni_blaze', chi: 24, type: 'oni_blaze' },
          { id: 'dusk_moon',     motion: 'ff',   motionTxt: '→→+J',   label: 'DUSK MOON',     anim: 'kuro_sig_dusk_moon', chi: 26, type: 'dusk_moon' },
          { id: 'eight_maidens', motion: 'dfdf', motionTxt: '↓→↓→+J', label: 'EIGHT MAIDENS', anim: 'kuro_sk_blitz',      chi: 0,  type: 'eight_maidens', isUlt: true },
        ]
      },
      CHAR_SHION: {
        name: 'SHION', accent: '#88e8ff', accentDark: '#2098d8', vfxPal: 'CYAN',
        walkSpd: 1.80, jumpVz: 5.05, grav: 0.28, weaponBonusReach: 18,
        r1: ['shion_r1_draw', 'shion_r1_flash_cut', 'shion_r1_return'],
        air: 'shion_air_cut',
        idleFrame: () => ANIMS['shion_r1_draw'].frames[ANIMS['shion_r1_draw'].frames.length - 1],
        airFrame: () => ANIMS['shion_air_cut'] ? ANIMS['shion_air_cut'].frames[0] : ANIMS['shion_r1_draw'].frames[0],
        walkFrames: () => ANIMS['shion_run'] ? ANIMS['shion_run'].frames : [ANIMS['shion_r1_draw'].frames[ANIMS['shion_r1_draw'].frames.length - 1]],
        skills: [
          { id: 'horizon_draw',   motion: 'df',   motionTxt: '↓→+J',   label: 'HORIZON DRAW (横斩)',  anim: 'shion_sig_horizon_draw', chi: 20, type: 'horizon_draw' },
          { id: 'swallow_return', motion: 'du',   motionTxt: '↓↑+J',   label: 'SWALLOW RETURN (燕返)', anim: 'shion_sig_swallow',      chi: 24, type: 'swallow_return', airOk: true },
          { id: 'shion_phantom',  motion: 'ff',   motionTxt: '→→+J',   label: 'STEP-CUT (残像踏前斩)', anim: 'shion_sig_phantom_step', chi: 26, type: 'shion_phantom' },
          { id: 'moonlit_sever',  motion: 'dfdf', motionTxt: '↓→↓→+J', label: 'MOONLIT SEVER (月下断)', anim: 'shion_ult_moonlit',     chi: 0,  type: 'moonlit_sever', isUlt: true },
        ]
      },
      CHAR_KAI: {
        name: 'KAI', accent: '#ffd070', accentDark: '#e04828', vfxPal: 'GOLD',
        walkSpd: 1.66, jumpVz: 4.85, grav: 0.29, weaponBonusReach: 0,
        r1: ['kai_r1_jab', 'kai_r1_cross', 'kai_r1_uppercut'],
        air: 'kai_air_kick',
        idleFrame: () => ANIMS['kai_r1_jab'].frames[ANIMS['kai_r1_jab'].frames.length - 1],
        airFrame: () => ANIMS['kai_air_kick'] ? ANIMS['kai_air_kick'].frames[0] : ANIMS['kai_r1_jab'].frames[0],
        walkFrames: () => ANIMS['kai_run'] ? ANIMS['kai_run'].frames : [ANIMS['kai_r1_jab'].frames[ANIMS['kai_r1_jab'].frames.length - 1]],
        skills: [
          { id: 'hadou_pulse',    motion: 'df',   motionTxt: '↓→+J',   label: 'HADOU PULSE',   anim: 'kai_sig_hadou',     chi: 20, type: 'hadou_pulse' },
          { id: 'rising_dragon',  motion: 'du',   motionTxt: '↓↑+J',   label: 'RISING DRAGON', anim: 'kai_sig_shoryu',    chi: 24, type: 'rising_dragon' },
          { id: 'hurricane_kick', motion: 'ff',   motionTxt: '→→+J',   label: 'HURRICANE',     anim: 'kai_sig_hurricane', chi: 26, type: 'hurricane_kick' },
          { id: 'shinku_hadou',   motion: 'dfdf', motionTxt: '↓→↓→+J', label: 'SHINKU HADOU',  anim: 'kai_ult_shinku',    chi: 0,  type: 'shinku_hadou', isUlt: true },
        ]
      }
    };
  }

  function createWorld(opts) {
    const o = opts || {};
    return {
      curChar: o.curChar || 'CHAR_KURO',
      skillLv: o.skillLv || 1,
      skillLevels: {},
      stats: { vit: 1, str: 1, chi: 1, flow: 1 },
      paused: false,
      aiMode: o.aiMode || 'active',
      godMode: !!o.godMode,
      tick: 0, hitstop: 0, shakeT: 0, shakeMag: 0, ultFreeze: 0, ultDarkT: 0,
      bannerTxt: '', bannerT: 0,
      camX: o.camX || 0, camY: o.camY || 0,
      enemies: [], projectiles: [], pickups: [], vfx: [], floats: [],
      slashBeams: [], slashLines: [], echoCuts: [], burnZones: [], afterimages: [],
      bloodstain: null,
      dirHistory: [], keys: {},
      player: {
        x: o.startX !== undefined ? o.startX : 125,
        y: o.startY !== undefined ? o.startY : 194,
        z: 0, vx: 0, vy: 0, vz: 0, face: 1,
        hp: 130, maxHp: 130, chi: 100, maxChi: 100, chiFrac: 0, ult: o.startUlt !== undefined ? o.startUlt : 0, maxUlt: 100,
        flasks: 2, maxFlasks: 2, deadT: 0, souls: o.startSouls !== undefined ? o.startSouls : 0,
        state: 'idle', anim: null, fIdx: 0, fTick: 0, comboStep: 0, comboWindow: 0,
        postJ3Pause: 0, invuln: 0, hurtT: 0, flash: 0, hitSet: new Set(),
        hitConfirmed: false, bufferedJ: 0, bufferedSkill: null,
        sprinting: false, sprintT: 0, lastTapDir: null, lastTapT: -99,
        vertHoldT: 0, vertHoldDir: 0,
        dodgeT: 0, dodgeCd: 0, drinkT: 0, drinkDur: 0, drinkApplied: false, perfectDodgedThisRoll: false,
        bufferedDodge: 0, bufferedJump: 0,
        fallT: 0, fallRespawnX: 46, fallRespawnY: 194,
        skillType: null, skillTriggered: false, ultMode: null, ultPhase: 0, ultTick: 0, ultCounter: 0,
        phasing: false, radius: 12,
        comboCount: 0, comboTimer: 0
      }
    };
  }

  function getSkillLv(world, skillType) {
    if (skillType && world.skillLevels && world.skillLevels[skillType] !== undefined) {
      return world.skillLevels[skillType];
    }
    return world.skillLv || 1;
  }

  function setAllSkillLevels(world, lv) {
    world.skillLv = lv;
    world.skillLevels = {};
  }

  function skillScale(world, skillType) { return 1 + (getSkillLv(world, skillType) - 1) * 0.16; }
  function getStrMult(world) { return 1 + ((world.stats ? world.stats.str : 1) - 1) * 0.15; }
  function getPoiseMult(world) { return 1 + ((world.stats ? world.stats.str : 1) - 1) * 0.12; }
  const FLOW_MAX_LV = 13; // 1.6 + 12*0.45 = 7.0/s cap
  function getChiRegenPerSec(world) {
    const flowLv = (world.stats && world.stats.flow) ? world.stats.flow : 1;
    return Math.min(7.0, 1.6 + Math.max(0, flowLv - 1) * 0.45);
  }

  function getPlayerProjectileStrength(world, skillType, mult) {
    const lv = getSkillLv(world, skillType);
    const strLv = (world.stats && world.stats.str) ? world.stats.str : 1;
    const chiLv = (world.stats && world.stats.chi) ? world.stats.chi : 1;
    // Base 100 at Lv.1 (cancels normal foes 75-115, beaten by Elites 190 & Bosses 270-300).
    // Grows slowly with skill level (+19/lv) & STR/CHI (+8/lv each) to eventually overpower Elites & Bosses.
    const base = 100 + (lv - 1) * 19 + (strLv - 1) * 8 + (chiLv - 1) * 8;
    return Math.max(1, Math.round(base * (mult || 1.0)));
  }

  function resolveProjectileClash(world, pA, pB, env) {
    if (!pA || !pB || pA.t <= 0 || pB.t <= 0) return null;
    const sA = Math.max(1, pA.strength || 100);
    const sB = Math.max(1, pB.strength || 100);
    if (!pA.maxStrength) pA.maxStrength = sA;
    if (!pB.maxStrength) pB.maxStrength = sB;
    if (!pA.baseDmg) pA.baseDmg = pA.dmg;
    if (!pB.baseDmg) pB.baseDmg = pB.dmg;

    const strong = Math.max(sA, sB);
    const weak = Math.min(sA, sB);
    const mx = (pA.x + pB.x) * 0.5;
    const my = (pA.y + pB.y) * 0.5;

    // Within 50% strength -> mutual cancel!
    if (strong <= weak * 1.5) {
      pA.t = 0;
      pB.t = 0;
      spawnImpact(world, mx, my, 'break', true);
      spawnBurst(world, mx, my, 'GOLD', 10);
      spawnBurst(world, mx, my, 'CYAN', 6);
      playSfx(env, 'clash');
      spawnFloat(world, mx, my - 18, 'CLASH!', '#ffea70');
      world.hitstop = Math.max(world.hitstop, 3);
      world.shakeT = Math.max(world.shakeT, 4);
      world.shakeMag = Math.max(world.shakeMag, 2);
      return 'cancel';
    }

    // Outside 50% band -> weak one is gone, strong one remains with reduced strength!
    const playerWins = sA > sB;
    const winner = playerWins ? pA : pB;
    const loser = playerWins ? pB : pA;
    loser.t = 0;
    winner.strength = Math.max(1, Math.round(strong - weak));
    const ratio = Math.max(0.45, winner.strength / (winner.maxStrength || strong));
    winner.dmg = Math.max(1, Math.round((winner.baseDmg || winner.dmg) * ratio));

    spawnImpact(world, loser.x, loser.y, 'heavy', true);
    spawnBurst(world, loser.x, loser.y, playerWins ? 'CYAN' : 'GOLD', 9);
    playSfx(env, 'clash');
    spawnFloat(
      world, loser.x, loser.y - 18,
      playerWins ? 'OVERPOWER!' : 'WEAKENED!',
      playerWins ? '#7ce8ff' : '#ff9850'
    );
    world.hitstop = Math.max(world.hitstop, 2);
    world.shakeT = Math.max(world.shakeT, 3);
    world.shakeMag = Math.max(world.shakeMag, 2);
    return playerWins ? 'player_win' : 'enemy_win';
  }

  /** Unified chasm-fall physics step shared by Player & Enemies. Returns true when fall ends. */
  function stepChasmFall(actor, tick) {
    actor.x += actor.vx;
    actor.z += actor.vz;
    actor.vz -= 0.24;
    if (tick % 6 === 0) actor.face = -actor.face;
    actor.fallT--;
    return actor.fallT <= 0;
  }

  function startChasmFall(world, respawnX, respawnY) {
    const p = world.player;
    if (p.state === 'fall') return;
    const interruptedDrink = (p.state === 'drink' && !p.drinkApplied);
    p.state = 'fall';
    p.drinkT = 0; p.drinkDur = 0; p.drinkApplied = false;
    p.ultMode = null;
    p.phasing = true;
    p.fallT = 38;
    p.fallRespawnX = respawnX;
    p.fallRespawnY = respawnY;
    p.vx = p.face * 0.45;
    p.vz = -1.2;
    p.invuln = 48;
    spawnBurst(world, p.x, p.y - 6, 'GOLD', 6);
    spawnFloat(world, p.x, p.y - 36, interruptedDrink ? 'INTERRUPTED!' : 'WHOA!!', interruptedDrink ? '#ffaa48' : '#ffea70');
  }

  function spawnFloat(world, x, y, text, color) {
    world.floats.push({ x, y, text: String(text), color: color || '#fff', t: 38 });
  }

  function spawnBurst(world, x, y, pal, count) {
    const n = count || 6;
    for (let i = 0; i < n; i++) {
      const a = (Math.PI * 2 * i) / n + Math.random() * 0.4;
      const spd = 1.2 + Math.random() * 2.2;
      world.vfx.push({ kind: 'spark', x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd - 0.8, pal, t: 14, maxT: 14 });
    }
  }

  function spawnImpact(world, x, y, style, heavy) {
    const dur = (style === 'break' || style === 'ko') ? 11 : (heavy ? 8 : 6);
    world.vfx.push({
      kind: 'impact', x, y, style: style || 'light',
      radius: (style === 'break' || style === 'ko') ? 18 : (heavy ? 15 : 10),
      seed: Math.random() * 1.6, t: dur, maxT: dur
    });
  }

  function spawnDust(world, x, y, dir) {
    world.vfx.push({ kind: 'dust', x, y: y - 2, vx: -(dir || 0) * 0.6, vy: -0.25, t: 10, maxT: 10 });
  }

  function playSfx(env, name) {
    if (env && env.sfx && typeof env.sfx.play === 'function') {
      env.sfx.play(name);
    } else if (root.SoulfistSFX && typeof root.SoulfistSFX.play === 'function') {
      root.SoulfistSFX.play(name);
    }
  }

  function detectMotion(world) {
    const p = world.player;
    const fwd = p.face > 0 ? 'R' : 'L';
    const rUlt = world.dirHistory.filter(d => world.tick - d.t <= 36).map(d => d.dir);
    let st = 0;
    for (const d of rUlt) { if (d === ['D', fwd, 'D', fwd][st]) { st++; if (st === 4) return 'dfdf'; } }
    const recent = world.dirHistory.filter(d => world.tick - d.t <= 14);
    let bestMot = null, bestT = -1;
    for (let i = recent.length - 1; i >= 1; i--) {
      if (recent[i].dir === fwd && recent[i - 1].dir === 'D') {
        if (recent[i].t > bestT) { bestT = recent[i].t; bestMot = 'df'; }
        break;
      }
    }
    for (let i = recent.length - 1; i >= 1; i--) {
      if (recent[i].dir === 'U' && recent[i - 1].dir === 'D') {
        if (recent[i].t > bestT) { bestT = recent[i].t; bestMot = 'du'; }
        break;
      }
    }
    // Sustained sprint (>8f) reserves J for free Dash Strike; quick double-tap →→+J fires the ff skill!
    if (!(p.sprinting && (p.sprintT || 0) > 8)) {
      for (let i = recent.length - 1; i >= 1; i--) {
        if (recent[i].dir === fwd && recent[i - 1].dir === fwd) {
          if (recent[i].t > bestT) { bestT = recent[i].t; bestMot = 'ff'; }
          break;
        }
      }
    }
    return bestMot;
  }

  function applyHitToEnemy(world, en, dmg, poiseDmg, kbX, launchVz, fighters, env, opts) {
    const EE = env.EE;
    const o = opts || {};
    const scaledDmg = Math.max(1, Math.round(dmg * getStrMult(world)));
    const scaledPoise = Math.max(1, Math.round(poiseDmg * getPoiseMult(world)));
    const p = world.player;
    p.hitConfirmed = true;
    const hitX = o.hitX !== undefined ? o.hitX : (p.x + (en.x - p.x) * 0.65);
    const hitY = o.hitY !== undefined ? o.hitY : (en.y - 20 - en.z);
    EE.applyHit(en, scaledDmg, scaledPoise, kbX, launchVz, {
      player: p,
      vfxPal: fighters[world.curChar].vfxPal,
      aiMode: world.aiMode,
      pickups: world.pickups,
      hitX, hitY,
      heavy: o.heavy,
      isSkill: o.isSkill !== undefined ? !!o.isSkill : (p.state === 'skill' || !!p.ultMode),
      spawnFloat: (x, y, t, c) => spawnFloat(world, x, y, t, c),
      spawnBurst: (x, y, pPal, n) => spawnBurst(world, x, y, pPal, n),
      spawnImpact: (x, y, st, h) => spawnImpact(world, x, y, st, h),
      playSfx: (name) => playSfx(env, name),
      setHitstop: (v) => { world.hitstop = Math.max(world.hitstop, v); },
      setShake: (t, m) => { world.shakeT = Math.max(world.shakeT, t); world.shakeMag = Math.max(world.shakeMag, m); },
      onEnemyDefeated: env.onEnemyDefeated,
      onBossPhase2: env.onBossPhase2
    });
  }

  const FLASK_DRINK_FRAMES = 44; // ~0.73s total channel (34f windup + 10f recovery)
  const FLASK_HEAL_AT = 10;      // Heal & flask consumption land after 34f windup

  function useSoulFlask(world, env) {
    const p = world.player;
    if (world.paused || p.ultMode || p.z > 1) return false;
    if (p.state !== 'idle' && p.state !== 'walk') return false;
    if ((p.flasks || 0) <= 0) {
      spawnFloat(world, p.x, p.y - 42, 'NO FLASKS!', '#ff6868');
      playSfx(env, 'guard');
      return false;
    }
    if (p.hp >= p.maxHp) return false;
    p.state = 'drink';
    p.drinkT = FLASK_DRINK_FRAMES;
    p.drinkDur = FLASK_DRINK_FRAMES;
    p.drinkApplied = false;
    p.vx = 0; p.vy = 0; p.sprinting = false;
    p.bufferedJ = 0; p.bufferedSkill = null; p.bufferedDodge = 0; p.bufferedJump = 0;
    spawnBurst(world, p.x, p.y - 16, 'CYAN', 3);
    playSfx(env, 'windup');
    return true;
  }

  function applyHitToPlayer(world, dmg, kbX, env) {
    const p = world.player;
    if (p.ultMode || p.state === 'dead') return;
    if (p.invuln > 0) {
      if (p.state === 'dodge' && !p.perfectDodgedThisRoll) {
        p.perfectDodgedThisRoll = true;
        p.chi = Math.min(p.maxChi, p.chi + 18);
        p.ult = Math.min(p.maxUlt, p.ult + 6);
        world.hitstop = Math.max(world.hitstop, 4);
        spawnBurst(world, p.x, p.y - 18, 'GOLD', 8);
        spawnFloat(world, p.x, p.y - 48, 'PERFECT DODGE! +18', '#ffea70');
        playSfx(env, 'perfectDodge');
      }
      return;
    }
    if (p.state === 'drink') {
      const interruptedHeal = !p.drinkApplied;
      p.drinkT = 0;
      p.drinkApplied = false;
      if (interruptedHeal) spawnFloat(world, p.x, p.y - 52, 'INTERRUPTED!', '#ffaa48');
    }
    p.hp = Math.max(0, p.hp - dmg);
    p.invuln = 26; p.flash = 8; p.state = 'hurt'; p.hurtT = 14; p.vx = kbX; p.phasing = false;
    p.sprinting = false; p.bufferedJ = 0; p.bufferedSkill = null;
    p.ult = Math.min(p.maxUlt, p.ult + 5);
    world.hitstop = 5; world.shakeT = 7; world.shakeMag = 3;
    spawnImpact(world, p.x, p.y - 20, 'heavy', true);
    playSfx(env, 'playerHurt');
    spawnFloat(world, p.x, p.y - 40, '-' + dmg, '#ff6868');
    if (p.hp <= 0) {
      if (world.godMode) {
        p.hp = p.maxHp;
        spawnFloat(world, p.x, p.y - 54, 'AUTO REVIVE', '#ffea70');
      } else {
        // Dramatic Soulslike death animation: freeze, knockback collapse, "YOU DIED", then respawn
        p.state = 'dead';
        p.deadT = 110;
        p.ultMode = null;
        p.phasing = true;
        p.invuln = 120;
        p.vx = (kbX || -p.face * 2.4) * 0.9;
        p.vz = 2.8;
        world.hitstop = 12;
        world.shakeT = 14;
        world.shakeMag = 5;
        spawnBurst(world, p.x, p.y - 16, 'CRIMSON', 14);
        playSfx(env, 'playerDeath');
      }
    }
  }

  function startNormalAttack(world, fighters, ANIMS, env) {
    const p = world.player;
    const f = fighters[world.curChar];
    if (p.z <= 2 && p.postJ3Pause > 0) {
      p.bufferedJ = Math.max(p.bufferedJ, 6);
      return;
    }
    p.bufferedJ = 0;
    p.bufferedSkill = null;
    p.hitConfirmed = false;
    // Allow snappy mid-combo turn-around (Final Fight / SoR4 style)
    if (world.keys['a'] || world.keys['arrowleft']) p.face = -1;
    else if (world.keys['d'] || world.keys['arrowright']) p.face = 1;

    if (p.z > 2) {
      p.state = 'air_atk';
      p.anim = ANIMS[f.air];
      p.fIdx = 0; p.fTick = 0; p.hitSet.clear();
      p.skillType = 'air';
      playSfx(env, 'whiffLight');
      return;
    }

    // Sprint Dash Strike!
    if (p.sprinting) {
      p.sprinting = false;
      p.comboStep = 3;
      p.comboWindow = 0;
      p.state = 'atk';
      p.anim = ANIMS[f.r1[2]];
      p.fIdx = 0; p.fTick = 0; p.hitSet.clear();
      p.skillType = 'dash_atk';
      p.vx = p.face * 4.4;
      spawnDust(world, p.x, p.y, p.face);
      playSfx(env, 'whiffHeavy');
      if (world.curChar === 'CHAR_SHION') {
        world.vfx.push({ kind: 'shion_slash', x: p.x + p.face * 36, y: p.y - 20, face: p.face, t: 10, maxT: 10, step: 3 });
      }
      return;
    }

    p.comboStep = (p.comboWindow > 0 && p.comboStep < 3) ? p.comboStep + 1 : 1;
    p.comboWindow = 28;
    p.state = 'atk';
    p.anim = ANIMS[f.r1[p.comboStep - 1]];
    p.fIdx = 0; p.fTick = 0; p.hitSet.clear();
    p.skillType = 'r1_' + p.comboStep;
    p.vx = p.face * (p.comboStep === 3 ? 2.6 : 1.4);
    playSfx(env, p.comboStep === 3 ? 'whiffHeavy' : 'whiffLight');
    if (world.curChar === 'CHAR_SHION') {
      world.vfx.push({ kind: 'shion_slash', x: p.x + p.face * 34, y: p.y - 20, face: p.face, t: 10, maxT: 10, step: p.comboStep });
    }
  }

  const DODGE_CHI_COST = 10;
  const VERT_MOVE_BUFFER = 4; // Hold W/S ~66ms before shifting Y-lane so ↓→+J / ↓↑+J stay on-lane without sluggish feel!

  function startDodge(world, fighters, env) {
    const p = world.player;
    if (world.paused || p.state === 'drink' || p.state === 'fall' || p.state === 'dead' || p.ultMode) return false;
    if (p.dodgeCd > 0 || p.state === 'hurt' || p.state === 'dodge') {
      p.bufferedDodge = 8;
      return false;
    }
    if (p.chi < DODGE_CHI_COST) {
      spawnFloat(world, p.x, p.y - 44, 'LOW CHI', '#7ce8ff');
      playSfx(env, 'guard');
      return false;
    }
    p.bufferedDodge = 0;
    p.chi = Math.max(0, p.chi - DODGE_CHI_COST);
    let dir = -p.face;
    if (world.keys['a'] || world.keys['arrowleft']) dir = -1;
    else if (world.keys['d'] || world.keys['arrowright']) dir = 1;
    p.state = 'dodge';
    p.dodgeT = 14;
    p.dodgeCd = 22;
    p.invuln = 12;
    p.perfectDodgedThisRoll = false;
    p.phasing = true;
    p.sprinting = false;
    p.bufferedJ = 0;
    p.bufferedSkill = null;
    p.vx = dir * 4.8;
    const f = fighters[world.curChar];
    const fr = f.idleFrame();
    if (fr && fr.rows) {
      world.afterimages.push({ x: p.x, y: p.y, z: p.z, rows: fr.rows, anchor: fr.anchor_x || 16, face: p.face, life: 12 });
    }
    spawnDust(world, p.x, p.y, dir);
    playSfx(env, 'dodge');
    return true;
  }

  function startSkillObj(world, sk, fighters, ANIMS, env) {
    if (!sk) return;
    const p = world.player;
    const lv = getSkillLv(world, sk.type), sc = skillScale(world, sk.type);
    const minX = env.minX !== undefined ? env.minX : 16;
    const maxX = env.maxX !== undefined ? env.maxX : 404;

    if (sk.isUlt) {
      if (p.ult < p.maxUlt) { spawnFloat(world, p.x, p.y - 44, 'NEED FULL ULT', '#f88'); return; }
      p.ult = 0; world.ultFreeze = 16; world.ultDarkT = 95; world.shakeT = 16; world.shakeMag = 4;
      world.bannerTxt = sk.label + '!!'; world.bannerT = 70;
      playSfx(env, 'ultFlash');
    } else {
      if (p.chi < sk.chi) { spawnFloat(world, p.x, p.y - 44, 'LOW CHI', '#7ce8ff'); return; }
      p.chi -= sk.chi;
      playSfx(env, 'whiffHeavy');
    }
    p.postJ3Pause = 0;
    p.sprinting = false;
    p.bufferedJ = 0;
    p.bufferedSkill = null;
    p.hitConfirmed = false;
    p.state = 'skill';
    p.anim = ANIMS[sk.anim];
    p.fIdx = 0; p.fTick = 0; p.hitSet.clear();
    p.skillType = sk.type;
    p.skillTriggered = false;
    p.phasing = (sk.type === 'dusk_moon' || sk.type === 'shion_phantom' || sk.isUlt);

    if (sk.type === 'shion_phantom') {
      p.invuln = 18;
      const dist = Math.round(95 + Math.min(145, (lv - 1) * 7));
      const startX = p.x;
      const endX = Math.max(minX, Math.min(maxX, p.x + p.face * dist));
      const echoes = 1 + Math.min(4, Math.floor((lv - 1) / 3));
      const cutFr = p.anim && (p.anim.frames[1] || p.anim.frames[0]);
      for (let i = 0; i < echoes; i++) {
        const ex = startX + (endX - startX) * ((i + 1) / (echoes + 1));
        if (cutFr) world.afterimages.push({ x: ex, y: p.y, z: 0, rows: cutFr.rows, anchor: cutFr.anchor_x || 18, face: p.face, life: 22 + i * 5 });
        world.echoCuts.push({ x: ex, y: p.y, face: p.face, t: 12 + i * 7, dmg: Math.round((16 + lv * 2.2) * sc), w: 46 });
      }
      const loX = Math.min(startX, endX) - 10, hiX = Math.max(startX, endX) + 10;
      for (const en of world.enemies) {
        if (!en.dead && en.x >= loX && en.x <= hiX && Math.abs(en.y - p.y) <= 22) {
          applyHitToEnemy(world, en, Math.round((24 + lv * 2.6) * sc), 38, p.face * 2.2, 0, fighters, env);
        }
      }
      world.slashLines.push({ x0: startX, y0: p.y - 18, x1: endX, y1: p.y - 18, color: '#88e8ff', life: 14, maxLife: 14, width: 3 });
      p.x = endX;
      spawnFloat(world, p.x, p.y - 46, 'STEP-CUT ' + echoes + 'X!', '#88e8ff');
    } else if (sk.type === 'moonlit_sever') {
      p.ultMode = 'moonlit_sever'; p.ultPhase = 1; p.ultTick = 0;
      p.ultCounter = 5 + Math.min(14, Math.floor((lv - 1) * 0.8)); p.invuln = 110;
    } else if (sk.type === 'eight_maidens') {
      p.ultMode = 'eight_maidens'; p.ultPhase = 1; p.ultTick = 0;
      p.ultCounter = 8 + Math.min(10, lv - 1);
      p.ultSlamsTotal = lv >= 10 ? (3 + Math.min(3, Math.floor((lv - 10) / 3))) : 0;
      p.ultSlamsLeft = p.ultSlamsTotal;
      const alive = world.enemies.filter(e => !e.dead);
      p.ultTarget = alive.length
        ? alive.reduce((best, e) => Math.hypot(e.x - p.x, e.y - p.y) < Math.hypot(best.x - p.x, best.y - p.y) ? e : best)
        : null;
      p.invuln = 110;
    } else if (sk.type === 'shinku_hadou') {
      p.ultMode = 'shinku_hadou'; p.ultPhase = 1; p.ultTick = 0;
      p.ultCounter = 8 + Math.min(16, lv - 1); p.invuln = 90;
    } else if (sk.type === 'oni_blaze') {
      p.vz = 4.9 + Math.min(2.4, (lv - 1) * 0.12);
      p.vx = p.face * (2.2 + Math.min(3.0, (lv - 1) * 0.12));
      p.invuln = 14;
    } else if (sk.type === 'rising_dragon') {
      p.vz = 5.0 + Math.min(2.4, (lv - 1) * 0.12);
      p.vx = p.face * 2.1; p.invuln = 18;
      spawnBurst(world, p.x, p.y - 12, 'CYAN', 10);
    } else if (sk.type === 'dusk_moon') {
      p.vx = p.face * (4.8 + Math.min(3.2, (lv - 1) * 0.16));
      p.invuln = 16;
    } else if (sk.type === 'hurricane_kick') {
      p.vx = p.face * 2.6;
      if (p.z <= 2) p.vz = 2.6;
    }
  }

  function canCancelNormalForJ(p) {
    if (p.state !== 'atk') return false;
    if (p.comboStep >= 3) return false;
    const len = (p.anim && p.anim.frames) ? p.anim.frames.length : 1;
    // Allow crisp cancel once hit-confirmed & active frame played, or on final recovery frame
    return (p.hitConfirmed && p.fIdx >= 1 && p.fTick >= 2) || (p.fIdx >= Math.max(1, len - 1));
  }

  function handleJButton(world, fighters, ANIMS, env) {
    const p = world.player;
    if (world.paused || p.state === 'hurt' || p.state === 'drink' || p.state === 'fall' || p.state === 'dead' || p.ultMode) return;
    if (p.state === 'dodge') { p.bufferedJ = 6; return; }
    const f = fighters[world.curChar];
    const airborne = p.z > 2;
    const mot = detectMotion(world);
    const sk = mot ? f.skills.find(s => s.motion === mot && (!airborne || s.airOk)) : null;

    if (sk) {
      // Skills can 0f-cancel normals on active/hit-confirm; buffer if pressed on startup frame 0
      if (p.state === 'atk' && p.fIdx < 1 && !p.hitConfirmed) {
        p.bufferedSkill = sk; p.bufferedJ = 10;
        return;
      }
      if (p.state === 'skill') return;
      world.dirHistory.length = 0;
      startSkillObj(world, sk, fighters, ANIMS, env);
      return;
    }

    // Never self-cancel mid-skill or mid-air-attack!
    if (p.state === 'skill' || p.state === 'air_atk') {
      p.bufferedJ = 8;
      return;
    }
    // Never self-cancel a normal swing before its cancel window — buffer it cleanly!
    if (p.state === 'atk') {
      if (canCancelNormalForJ(p)) {
        startNormalAttack(world, fighters, ANIMS, env);
      } else {
        p.bufferedJ = 10;
      }
      return;
    }
    startNormalAttack(world, fighters, ANIMS, env);
  }

  function stepWorld(world, fighters, env) {
    if (world.paused) return false;
    const EE = env.EE;
    const p = world.player;
    const W = env.W || 320, PLAY_H = env.PLAY_H || 172;
    const minX = env.minX !== undefined ? env.minX : 14;
    const maxX = env.maxX !== undefined ? env.maxX : 406;

    world.tick++;
    if (world.bannerT > 0) world.bannerT--;
    if (world.shakeT > 0) world.shakeT--;
    if (world.ultDarkT > 0) world.ultDarkT--;
    if (world.ultFreeze > 0) { world.ultFreeze--; return false; }
    if (world.hitstop > 0) { world.hitstop--; return false; }

    const f = fighters[world.curChar];
    if (p.invuln > 0) p.invuln--;
    if (p.flash > 0) p.flash--;
    if (p.dodgeCd > 0) p.dodgeCd--;
    if (p.bufferedDodge > 0) p.bufferedDodge--;
    if (p.bufferedJump > 0) p.bufferedJump--;
    if (p.bufferedJ > 0) {
      p.bufferedJ--;
      if (p.bufferedJ === 0) p.bufferedSkill = null;
    }
    if (p.comboWindow > 0) p.comboWindow--;
    if (p.postJ3Pause > 0) p.postJ3Pause--;
    if (p.comboTimer > 0) { p.comboTimer--; if (p.comboTimer === 0) p.comboCount = 0; }
    // Deliberate tactical Chi regen (1.6/s base + 0.45/s per CHI FLOW lv) + melee hits (+5) + Perfect Dodge (+18)
    if (p.chi < p.maxChi) {
      p.chiFrac = (p.chiFrac || 0) + getChiRegenPerSec(world) / 60;
      if (p.chiFrac >= 1) {
        const gain = Math.floor(p.chiFrac);
        p.chiFrac -= gain;
        p.chi = Math.min(p.maxChi, p.chi + gain);
      }
    } else {
      p.chiFrac = 0;
    }

    const hitEnemy = (en, dmg, poiseDmg, kbX, launchVz, opts) => applyHitToEnemy(world, en, dmg, poiseDmg, kbX, launchVz, fighters, env, opts);

    // 1. Player State Machine (Dead / Fall / Ultimates / Hurt / Attack / Walk)
    if (p.state === 'dead') {
      p.x += p.vx; p.vx *= 0.88;
      if (p.z > 0 || p.vz !== 0) {
        p.z += p.vz; p.vz -= f.grav;
        if (p.z <= 0) {
          p.z = 0; p.vz = 0; p.vx *= 0.35;
          spawnBurst(world, p.x, p.y - 2, 'GOLD', 6);
          playSfx(env, 'bounce');
        }
      }
      if (env.clampPlayer) env.clampPlayer(p);
      p.deadT--;
      if (p.deadT <= 0) {
        // Drop recoverable Soul Bloodstain (1 chance to reclaim!)
        if ((p.souls || 0) > 0) {
          world.bloodstain = { x: p.x, y: p.y, souls: p.souls };
          p.souls = 0;
        }
        p.state = 'idle'; p.phasing = false;
        p.z = 0; p.vx = 0; p.vy = 0; p.vz = 0;
        p.ult = 0;
        p.flasks = p.maxFlasks;
        if (env && env.onPlayerDeath) env.onPlayerDeath(world);
        else { p.hp = p.maxHp; p.chi = p.maxChi; }
      }
    } else if (p.state === 'fall') {
      if (stepChasmFall(p, world.tick)) {
        p.x = p.fallRespawnX;
        p.y = p.fallRespawnY;
        p.z = 0; p.vx = 0; p.vy = 0; p.vz = 0;
        p.state = 'idle'; p.phasing = false;
        p.invuln = 0;
        applyHitToPlayer(world, 25, -1.5, env);
        p.invuln = 42;
        spawnBurst(world, p.x, p.y - 10, 'GOLD', 8);
        spawnFloat(world, p.x, p.y - 46, 'CHASM FALL!', '#ff5868');
      }
    } else if (p.ultMode) {
      p.ultTick++;
      const lv = getSkillLv(world, p.ultMode), sc = skillScale(world, p.ultMode);
      if (p.ultMode === 'moonlit_sever') {
        if (p.ultPhase === 1 && p.ultTick % 4 === 0) {
          const x0 = world.camX + 10 + Math.random() * (W - 20);
          const y0 = world.camY + 12 + Math.random() * (PLAY_H - 24);
          const ang = (Math.random() - 0.5) * 1.4;
          const len = 95 + Math.random() * 140;
          world.slashLines.push({ x0: x0 - Math.cos(ang)*len/2, y0: y0 - Math.sin(ang)*len/2, x1: x0 + Math.cos(ang)*len/2, y1: y0 + Math.sin(ang)*len/2, color: '#a8f0ff', life: 28, maxLife: 28, width: 2 });
          p.ultCounter--;
          if (p.ultCounter <= 0) { p.ultPhase = 2; p.ultTick = 0; spawnFloat(world, p.x, p.y - 48, '*CLICK* RESHEATH!', '#ffea70'); }
        } else if (p.ultPhase === 2 && p.ultTick === 20) {
          world.shakeT = 16; world.shakeMag = 5;
          for (const en of world.enemies) {
            if (!en.dead) hitEnemy(en, Math.round((85 + lv * 10) * sc), 240, p.face * 4.5, 4.0, { heavy: true });
          }
          p.ultMode = null; p.ultTarget = null; p.state = 'idle'; p.phasing = false;
          p.invuln = Math.min(p.invuln, 16); world.ultDarkT = Math.min(world.ultDarkT, 14);
        }
      } else if (p.ultMode === 'eight_maidens') {
        const endEightMaidens = () => {
          p.ultMode = null; p.ultPhase = 0; p.ultTarget = null;
          p.state = 'idle'; p.phasing = false;
          p.invuln = Math.min(p.invuln, 18);
          world.ultDarkT = Math.min(world.ultDarkT, 16);
        };
        if (!p.ultTarget || p.ultTarget.dead) {
          p.ultTarget = world.enemies.find(e => !e.dead) || null;
        }
        const target = p.ultTarget;
        if (!target) {
          // No living target left — dash briefly and exit cleanly instead of freezing
          p.x = Math.max(minX, Math.min(maxX, p.x + p.face * 4.5));
          if (p.ultTick >= 10) endEightMaidens();
        } else if (p.ultPhase === 1) {
          // Phase 1: Rapid X-slash flurry (non-lethal lock so enemy never drops early mid-super!)
          if (p.ultTick % 4 === 0) {
            p.face = (p.ultCounter % 2 === 0) ? 1 : -1;
            p.x = Math.max(minX, Math.min(maxX, target.x - p.face * 20));
            p.y = target.y;
            if (p.anim && p.anim.frames && p.anim.frames.length) {
              p.fIdx = p.ultCounter % p.anim.frames.length;
            }
            const ang = (Math.random() - 0.5) * 1.4;
            const slLen = 32 + Math.random() * 22;
            world.slashLines.push({
              x0: target.x - Math.cos(ang) * slLen, y0: target.y - 20 - Math.sin(ang) * slLen,
              x1: target.x + Math.cos(ang) * slLen, y1: target.y - 20 + Math.sin(ang) * slLen,
              color: (p.ultCounter % 2 === 0) ? '#f8b8ff' : '#ffea70', life: 10, maxLife: 10, width: 2
            });
            hitEnemy(target, Math.round((10 + lv * 1.4) * sc), 38, p.face * 0.6, 0, { heavy: false });
            spawnBurst(world, target.x, target.y - 18, 'VIOLET', 5);
            p.ultCounter--;
            if (p.ultCounter <= 0) {
              if (env.ANIMS && env.ANIMS['kuro_sig_dusk_moon']) {
                p.anim = env.ANIMS['kuro_sig_dusk_moon'];
                p.fIdx = Math.min(2, p.anim.frames.length - 1);
              }
              if (p.ultSlamsLeft > 0) {
                p.ultPhase = 2; p.ultTick = 0;
                spawnFloat(world, target.x, target.y - 56, 'KOF 97 MAX HAMMER!!', '#ffea70');
              } else {
                p.ultPhase = 3; p.ultTick = 0;
              }
            }
          }
        } else if (p.ultPhase === 2) {
          // Phase 2 (Lv.10+): KOF '97 MAX Ground-Hammer Slams (3+ crisp slams, non-lethal until final nuke!)
          const cycle = p.ultTick % 14;
          if (cycle === 1) {
            p.x = Math.max(minX, Math.min(maxX, target.x - p.face * 16));
            p.y = target.y;
            p.fIdx = 0;
          } else if (cycle === 7) {
            p.ultSlamsLeft--;
            const slamNum = Math.max(1, (p.ultSlamsTotal || 3) - p.ultSlamsLeft);
            p.x = Math.max(minX, Math.min(maxX, target.x - p.face * 16));
            p.y = target.y;
            p.fIdx = Math.min(2, (p.anim && p.anim.frames ? p.anim.frames.length - 1 : 2));
            const slamDmg = Math.round((18 + lv * 2.0) * sc);
            world.burnZones.push({ x: target.x, y: target.y, rx: 30, t: 95, dmg: Math.round((5 + lv * 0.6) * sc), cd: 16 });
            world.slashBeams.push({ x: target.x, y: target.y, z: 0, len: 56, h: 64, face: p.face, pal: 'VIOLET', life: 11, maxLife: 11, style: 'dusk_slam' });
            hitEnemy(target, slamDmg, 60, 0, 0, { heavy: true });
            world.shakeT = 10; world.shakeMag = 4;
            spawnFloat(world, target.x, target.y - 48, 'SLAM ' + slamNum + '!', '#ffea70');
            if (p.ultSlamsLeft <= 0) { p.ultPhase = 3; p.ultTick = 0; }
          }
        } else if (p.ultPhase === 3) {
          // Phase 3: Final Explosive Violet Flame Pillar Nuke (delivers the true KO!)
          if (p.ultTick === 6) {
            const nukeR = Math.round(76 + Math.min(140, (lv - 1) * 6));
            const nukeDmg = Math.round((48 + lv * 6) * sc);
            world.slashBeams.push({ x: target.x, y: target.y, z: 0, len: Math.round(nukeR * 0.9), h: 92, face: p.face, pal: 'VIOLET', life: 18, maxLife: 18, style: 'dusk_slam' });
            world.burnZones.push({ x: target.x, y: target.y, rx: Math.round(nukeR * 0.65), t: 110 + lv * 10, dmg: Math.round((6 + lv * 0.7) * sc), cd: 14 });
            spawnBurst(world, target.x, target.y - 16, 'VIOLET', 18);
            spawnBurst(world, target.x, target.y - 24, 'GOLD', 14);
            world.shakeT = 18; world.shakeMag = 5;
            for (const en of world.enemies) {
              if (!en.dead && Math.hypot(en.x - target.x, (en.y - target.y) * 1.5) <= nukeR) {
                hitEnemy(en, nukeDmg, 180, p.face * 5.0, 5.2, { heavy: true });
              }
            }
          }
          if (p.ultTick >= 16) endEightMaidens();
        }
      } else if (p.ultMode === 'shinku_hadou') {
        if (p.ultTick % 4 === 0) {
          const beamH = Math.round(24 + Math.min(44, (lv - 1) * 2.0));
          const isFinalTick = p.ultCounter <= 1;
          world.slashBeams.push({ x: p.x + p.face * 18, y: p.y - 18, z: p.z, len: 290, h: beamH, face: p.face, pal: 'CYAN', life: 6, maxLife: 6, style: 'shinku' });
          for (const en of world.enemies) {
            if (en.dead) continue;
            const dx = (en.x - p.x) * p.face;
            if (dx >= -10 && dx <= 300 && Math.abs(en.y - p.y) <= Math.max(24, Math.round(beamH * 0.72))) {
              if (isFinalTick) {
                hitEnemy(en, Math.round((16 + lv * 2.0) * sc), 80, p.face * 4.6, 4.2, { heavy: true });
              } else {
                hitEnemy(en, Math.round((11 + lv * 1.5) * sc), 34, p.face * 1.4, 0, { heavy: false });
              }
            }
          }
          world.shakeT = Math.max(world.shakeT, isFinalTick ? 14 : 5);
          world.shakeMag = Math.max(world.shakeMag, isFinalTick ? 4 : 2);
          p.ultCounter--;
          if (p.ultCounter <= 0) {
            p.ultMode = null; p.state = 'idle'; p.phasing = false;
            p.invuln = Math.min(p.invuln, 16); world.ultDarkT = Math.min(world.ultDarkT, 14);
          }
        }
      }
    } else if (p.state === 'drink') {
      p.drinkT--;
      if (!p.drinkApplied && p.drinkT % 6 === 0) spawnBurst(world, p.x, p.y - 16, 'CYAN', 1);
      if (!p.drinkApplied && p.drinkT <= FLASK_HEAL_AT) {
        p.drinkApplied = true;
        p.flasks = Math.max(0, (p.flasks || 0) - 1);
        const vit = (world.stats && world.stats.vit) ? world.stats.vit : 1;
        const heal = 65 + (vit - 1) * 10;
        p.hp = Math.min(p.maxHp, p.hp + heal);
        spawnBurst(world, p.x, p.y - 18, 'CYAN', 10);
        spawnFloat(world, p.x, p.y - 46, 'FLASK +' + heal + ' HP', '#88ff98');
        playSfx(env, 'flaskHeal');
      }
      if (p.drinkT <= 0) {
        p.state = 'idle';
        p.drinkApplied = false;
      }
    } else if (p.state === 'hurt') {
      p.x += p.vx; p.vx *= 0.82;
      p.hurtT--;
      if (p.hurtT <= 0) p.state = 'idle';
    } else if (p.state === 'dodge') {
      p.x += p.vx;
      p.vx *= (p.dodgeT <= 3 ? 0.72 : 0.88);
      if (p.dodgeT % 4 === 0) {
        const fr = f.idleFrame();
        if (fr && fr.rows) world.afterimages.push({ x: p.x, y: p.y, z: p.z, rows: fr.rows, anchor: fr.anchor_x || 16, face: p.face, life: 9 });
      }
      p.dodgeT--;
      if (p.dodgeT <= 0) { p.state = 'idle'; p.phasing = false; }
    } else if (p.state === 'atk' || p.state === 'air_atk' || p.state === 'skill') {
      const anim = p.anim;
      if (anim && anim.frames && anim.frames.length) {
        p.fTick++;
        const curDur = (anim.frames[p.fIdx] && anim.frames[p.fIdx].duration) || 4;
        if (p.fTick >= curDur) {
          p.fTick = 0; p.fIdx++;
          if (p.fIdx >= anim.frames.length) {
            if (p.state === 'atk' && p.comboStep === 3) p.postJ3Pause = 17;
            p.state = 'idle'; p.phasing = false;
            // Fire buffered follow-up cleanly right as attack ends
            if (p.bufferedJ > 0 && env.ANIMS) {
              if (p.bufferedSkill) {
                const bsk = p.bufferedSkill;
                p.bufferedSkill = null; p.bufferedJ = 0;
                startSkillObj(world, bsk, fighters, env.ANIMS, env);
              } else {
                startNormalAttack(world, fighters, env.ANIMS, env);
              }
            }
          }
        }
        // Fire buffered skill or J2/J3 combo cancel on the exact cancel frame!
        if (p.state === 'atk' && p.bufferedJ > 0 && env.ANIMS) {
          if (p.bufferedSkill && (p.hitConfirmed || p.fIdx >= 1)) {
            const bsk = p.bufferedSkill;
            p.bufferedSkill = null; p.bufferedJ = 0;
            world.dirHistory.length = 0;
            startSkillObj(world, bsk, fighters, env.ANIMS, env);
          } else if (!p.bufferedSkill && canCancelNormalForJ(p)) {
            startNormalAttack(world, fighters, env.ANIMS, env);
          }
        }
        const active = p.fIdx >= 1 && p.fIdx <= Math.max(1, anim.frames.length - 2);
        const isSkill = p.state === 'skill';
        const sp = p.skillType;
        const lv = getSkillLv(world, sp), sc = skillScale(world, sp);

        if (sp === 'horizon_draw' && active && !p.skillTriggered) {
          p.skillTriggered = true;
          const beamLen = Math.round(58 + Math.min(262, (lv - 1) * 14));
          const beamH = Math.round(14 + Math.min(22, (lv - 1) * 1.2));
          world.slashBeams.push({ x: p.x + p.face * 16, y: p.y - 18, z: p.z, len: beamLen, h: beamH, face: p.face, pal: 'CYAN', life: 14, maxLife: 14, style: 'horizon' });
          world.shakeT = Math.max(world.shakeT, 7); world.shakeMag = Math.max(world.shakeMag, 3);
          for (const en of world.enemies) {
            const dx = (en.x - p.x) * p.face;
            if (!en.dead && dx >= -10 && dx <= beamLen + 14 && Math.abs(en.y - p.y) <= Math.min(34, 18 + lv)) {
              hitEnemy(en, Math.round((30 + lv * 3.0) * sc), Math.round(52 * sc), p.face * 3.2, 0, { heavy: true });
            }
          }
        } else if (sp === 'swallow_return' && active && !p.skillTriggered) {
          p.skillTriggered = true;
          const echoes = lv >= 18 ? 3 : (lv >= 10 ? 2 : (lv >= 4 ? 1 : 0));
          const arcR = Math.round(48 + Math.min(44, (lv - 1) * 2.4));
          world.slashBeams.push({ x: p.x + p.face * 12, y: p.y - 20 - p.z, z: 0, len: arcR, h: arcR, face: p.face, pal: 'GOLD', life: 15, maxLife: 15, style: 'swallow' });
          for (const en of world.enemies) {
            const dx = (en.x - p.x) * p.face;
            if (!en.dead && dx >= -16 && dx <= arcR + 12 && Math.abs(en.y - p.y) <= 26) {
              hitEnemy(en, Math.round((28 + lv * 2.8) * sc), Math.round(48 * sc), p.face * 2.4, 4.4, { heavy: true });
            }
          }
          for (let i = 1; i <= echoes; i++) {
            world.echoCuts.push({ x: p.x + p.face * (20 + i * 20), y: p.y, face: p.face, t: i * 9, dmg: Math.round((16 + lv * 1.8) * sc), w: Math.round(arcR * 0.85), style: 'swallow', arcR });
          }
        } else if (sp === 'dark_crescent' && active && !p.skillTriggered) {
          p.skillTriggered = true;
          const baseDmg = Math.round((24 + lv * 2.4) * sc);
          const mainStr = getPlayerProjectileStrength(world, 'dark_crescent', 1.0);
          // Lv.1+: Deliberate ground wave (slowed for tactical counter-clashes, zero enemy-seeking)
          world.projectiles.push({
            from: 'player', kind: 'dark_crescent', x: p.x + p.face * 18,
            y: p.y - 8, baseY: p.y - 8, weave: 0, phase: 0,
            vx: p.face * (2.7 + Math.min(1.3, (lv - 1) * 0.055)), vy: 0,
            dmg: baseDmg, baseDmg, poiseDmg: Math.round(38 * sc),
            strength: mainStr, maxStrength: mainStr,
            radius: 13, pal: 'VIOLET', t: 105
          });
          // Lv.3+: Sinusoidal weave waves (1 at Lv.3, 2 opposite-phase at Lv.6+)
          if (lv >= 3) {
            const weaveCount = lv >= 6 ? 2 : 1;
            const weaveStr = getPlayerProjectileStrength(world, 'dark_crescent', 0.8);
            for (let i = 0; i < weaveCount; i++) {
              const wDmg = Math.round(baseDmg * 0.85);
              world.projectiles.push({
                from: 'player', kind: 'dark_crescent', x: p.x + p.face * 14,
                y: p.y - 8, baseY: p.y - 8, weave: Math.min(20, 9 + lv * 0.6), phase: i === 0 ? 0 : Math.PI,
                vx: p.face * 2.45, vy: 0,
                dmg: wDmg, baseDmg: wDmg, poiseDmg: Math.round(28 * sc),
                strength: weaveStr, maxStrength: weaveStr,
                radius: 12, pal: 'VIOLET', t: 118
              });
            }
          }
          // Lv.10+: Outward expanding geometric spiral waves!
          if (lv >= 10) {
            const spiralCount = 2 + Math.min(4, Math.floor((lv - 10) / 4));
            const spiralStr = getPlayerProjectileStrength(world, 'dark_crescent', 0.75);
            for (let i = 0; i < spiralCount; i++) {
              const sDmg = Math.round(baseDmg * 0.75);
              world.projectiles.push({
                from: 'player', kind: 'dark_crescent', x: p.x + p.face * 14, y: p.y - 8,
                spiral: true, cx: p.x + p.face * 14, cy: p.y - 8,
                ang: (i / spiralCount) * Math.PI * 2, rad: 12,
                radSpeed: 1.45 + Math.min(1.1, (lv - 10) * 0.06),
                vx: p.face * 0.6, vy: 0,
                dmg: sDmg, baseDmg: sDmg, poiseDmg: Math.round(24 * sc),
                strength: spiralStr, maxStrength: spiralStr,
                radius: 12, pal: 'GOLD', t: 88
              });
            }
          }
        } else if (sp === 'hadou_pulse' && active && !p.skillTriggered) {
          p.skillTriggered = true;
          const hitsLeft = 1 + Math.min(5, Math.floor((lv - 1) / 3));
          const hadouStr = getPlayerProjectileStrength(world, 'hadou_pulse', 1.05);
          const hDmg = Math.round((24 + lv * 2.4) * sc);
          world.projectiles.push({
            from: 'player', kind: 'hadou', x: p.x + p.face * 20, y: p.y - 18,
            vx: p.face * (2.95 + Math.min(1.3, (lv - 1) * 0.065)), vy: 0,
            hitsLeft, hitCd: 0,
            dmg: hDmg, baseDmg: hDmg, poiseDmg: Math.round((40 + lv * 2) * sc),
            strength: hadouStr, maxStrength: hadouStr,
            radius: Math.round(15 + Math.min(20, (lv - 1) * 1.2)), pal: 'CYAN', t: 105
          });
        } else if (sp === 'oni_blaze') {
          const pal = lv >= 12 ? 'CYAN' : (lv >= 8 ? 'GOLD' : (lv >= 4 ? 'CRIMSON' : 'VIOLET'));
          if (active && !p.skillTriggered) {
            p.skillTriggered = true;
            const arcW = Math.round(44 + Math.min(120, (lv - 1) * 5.0));
            const arcH = Math.round(56 + Math.min(84, (lv - 1) * 3.6));
            const launchVz = 4.6 + Math.min(3.2, (lv - 1) * 0.14);
            const kbX = p.face * (2.4 + Math.min(4.4, (lv - 1) * 0.2));
            world.slashBeams.push({ x: p.x + p.face * 10, y: p.y, z: p.z, len: arcW, h: arcH, face: p.face, pal, life: 16, maxLife: 16, style: 'oni_arc' });
            for (const en of world.enemies) {
              const dx = (en.x - p.x) * p.face;
              if (!en.dead && dx >= -10 && dx <= arcW && Math.abs(en.y - p.y) <= Math.min(36, 18 + lv)) {
                hitEnemy(en, Math.round((30 + lv * 3.2) * sc), Math.round(56 * sc), kbX, launchVz, { heavy: true });
              }
            }
          }
        } else if (sp === 'dusk_moon') {
          if (p.fIdx <= 1) {
            // Part 1: High-speed rush-trample hitting ALL enemies along the path + burning trail!
            p.vx = p.face * (5.2 + Math.min(3.4, (lv - 1) * 0.16));
            if (world.tick % 2 === 0) {
              const fr = anim.frames[Math.min(p.fIdx, anim.frames.length - 1)];
              if (fr) world.afterimages.push({ x: p.x, y: p.y, z: p.z, rows: fr.rows, anchor: fr.anchor_x || 16, face: p.face, life: 10 });
            }
            if (world.tick % 3 === 0) {
              world.burnZones.push({ x: p.x, y: p.y, rx: 16 + Math.min(20, lv), t: 70 + lv * 12, dmg: Math.round((4 + lv * 0.55) * sc), cd: 14 });
            }
            for (const en of world.enemies) {
              if (!en.dead && !p.hitSet.has(en) && Math.abs(en.x - p.x) <= 26 && Math.abs(en.y - p.y) <= 22) {
                p.hitSet.add(en);
                hitEnemy(en, Math.round((14 + lv * 1.5) * sc), Math.round(28 * sc), p.face * 2.2, 0, { heavy: false });
                if (EE.canDisplace(en)) {
                  en.x = Math.max(minX, Math.min(maxX, p.x + p.face * 20));
                }
                spawnFloat(world, en.x, en.y - 44, 'TRAMPLED!', '#f8b8ff');
              }
            }
          } else if (p.fIdx === 2 && !p.skillTriggered) {
            // Part 2: Ground-slam finale — massive Violet-Gold Burning Crater & Flame Pillar Eruption!
            p.skillTriggered = true;
            p.vx = 0;
            const slamX = Math.max(minX, Math.min(maxX, p.x + p.face * 18));
            const blastR = Math.round(54 + Math.min(120, (lv - 1) * 5.0));
            world.burnZones.push({ x: slamX, y: p.y, rx: Math.round(blastR * 0.72), t: 95 + lv * 18, dmg: Math.round((6 + lv * 0.75) * sc), cd: 14 });
            world.slashBeams.push({ x: slamX, y: p.y, z: 0, len: Math.round(blastR * 0.85), h: Math.round(56 + Math.min(54, lv * 2.5)), face: p.face, pal: 'VIOLET', life: 16, maxLife: 16, style: 'dusk_slam' });
            spawnBurst(world, slamX, p.y - 8, 'VIOLET', 14);
            spawnBurst(world, slamX, p.y - 16, 'GOLD', 10);
            spawnImpact(world, slamX, p.y - 8, 'heavy', true);
            playSfx(env, 'hitHeavy');
            world.shakeT = Math.max(world.shakeT, 10);
            world.shakeMag = Math.max(world.shakeMag, 4);
            const slamDmg = Math.round((28 + lv * 3.2) * sc);
            for (const en of world.enemies) {
              if (!en.dead && Math.hypot(en.x - slamX, (en.y - p.y) * 1.6) <= blastR) {
                hitEnemy(en, slamDmg, Math.round(56 * sc), p.face * 3.8, 4.2, { heavy: true });
              }
            }
          } else {
            p.vx *= 0.65;
          }
        } else if (sp === 'hurricane_kick' && active) {
          const pull = Math.round(36 + Math.min(60, (lv - 1) * 3));
          for (const en of world.enemies) {
            if (en.dead) continue;
            const d = Math.hypot(en.x - p.x, (en.y - p.y) * 1.6);
            if (d <= pull && d > 12 && EE.canDisplace(en)) { en.x += Math.sign(p.x - en.x) * 1.6; en.y += Math.sign(p.y - en.y) * 0.9; }
            if (d <= 34 && world.tick % 6 === 0) hitEnemy(en, Math.round((12 + lv * 1.4) * sc), 24, p.face * 1.8, 0);
          }
        } else if (active && !['shion_phantom', 'horizon_draw', 'swallow_return', 'dark_crescent', 'hadou_pulse', 'oni_blaze', 'dusk_moon', 'hurricane_kick'].includes(sp)) {
          const isDashAtk = sp === 'dash_atk';
          const baseReach = isSkill ? (58 * Math.min(1.9, sc)) : (44 + f.weaponBonusReach + (isDashAtk ? 8 : 0));
          const dmg = isSkill ? Math.round(34 * sc) : (isDashAtk ? 24 : (p.comboStep === 3 ? 28 : 16));
          const poiseDmg = isSkill ? Math.round(62 * sc) : (isDashAtk ? 42 : (p.comboStep === 3 ? 44 : 20));
          const launchVz = sp === 'rising_dragon' ? 5.2 : ((p.comboStep === 3 || isDashAtk) ? 4.4 : 0);
          const isHeavyHit = isSkill || isDashAtk || p.comboStep === 3;
          for (const en of world.enemies) {
            if (en.dead || p.hitSet.has(en)) continue;
            const dx = (en.x - p.x) * p.face;
            if (dx >= -14 && dx <= baseReach && Math.abs(en.y - p.y) <= 22) {
              p.hitSet.add(en);
              hitEnemy(en, dmg, poiseDmg, p.face * (isDashAtk ? 4.2 : (p.comboStep === 3 || isSkill ? 3.8 : 1.5)), launchVz, { heavy: isHeavyHit });
            }
          }
          for (const proj of world.projectiles) {
            if (proj.from === 'enemy' && proj.reflectable) {
              const dx = (proj.x - p.x) * p.face;
              if (dx >= -10 && dx <= baseReach + 10 && Math.abs(proj.y - (p.y - 16)) < 26) {
                const refStr = Math.max(300, getPlayerProjectileStrength(world, null, 1.2));
                proj.from = 'player'; proj.vx = -proj.vx * 1.45; proj.dmg = 55; proj.baseDmg = 55; proj.poiseDmg = 140; proj.pal = 'GOLD';
                proj.strength = refStr; proj.maxStrength = refStr;
                spawnImpact(world, proj.x, proj.y, 'break', true);
                playSfx(env, 'reflect');
                spawnFloat(world, proj.x, proj.y - 12, 'REFLECT!', '#ffea70'); world.hitstop = 5;
              }
            }
          }
        }
      } else {
        p.state = 'idle'; p.phasing = false;
      }
      p.x += p.vx; p.vx *= 0.84;
    } else {
      // Consume buffered dodge / jump / J cleanly on first actionable neutral frame
      if (p.bufferedDodge > 0 && p.dodgeCd <= 0 && startDodge(world, fighters, env)) {
        // dodge started
      } else if (p.bufferedJump > 0 && p.z <= 0) {
        p.bufferedJump = 0;
        p.vz = f.jumpVz;
        playSfx(env, 'jump');
      } else if (p.bufferedJ > 0 && p.postJ3Pause <= 0 && env.ANIMS) {
        if (p.bufferedSkill) {
          const bsk = p.bufferedSkill;
          p.bufferedSkill = null; p.bufferedJ = 0;
          startSkillObj(world, bsk, fighters, env.ANIMS, env);
        } else {
          startNormalAttack(world, fighters, env.ANIMS, env);
        }
      }
      let mx = 0, rawMy = 0, my = 0;
      if (world.keys['a'] || world.keys['arrowleft']) mx -= 1;
      if (world.keys['d'] || world.keys['arrowright']) mx += 1;
      if (world.keys['w'] || world.keys['arrowup']) rawMy -= 1;
      if (world.keys['s'] || world.keys['arrowdown']) rawMy += 1;
      // Vertical lane-hold buffer: 4 frames (~66ms) protects ↓→+J / ↓↑+J taps without sluggish reversals
      if (rawMy !== 0) {
        if (rawMy === p.vertHoldDir) p.vertHoldT++;
        else { p.vertHoldDir = rawMy; p.vertHoldT = (p.vertHoldT >= VERT_MOVE_BUFFER) ? VERT_MOVE_BUFFER : 1; }
        if (p.vertHoldT >= VERT_MOVE_BUFFER) my = rawMy;
      } else {
        p.vertHoldDir = 0;
        p.vertHoldT = 0;
      }
      if (mx !== 0) {
        p.face = mx > 0 ? 1 : -1;
        if (p.sprinting && (mx > 0 ? 'R' : 'L') !== p.lastTapDir) { p.sprinting = false; p.sprintT = 0; }
        if (p.sprinting) p.sprintT = (p.sprintT || 0) + 1;
      } else {
        p.sprinting = false;
        p.sprintT = 0;
      }
      const spd = p.sprinting ? (f.walkSpd * 1.62) : f.walkSpd;
      p.x += mx * spd + p.vx;
      p.vx *= 0.65;
      if (Math.abs(p.vx) < 0.08) p.vx = 0;
      p.y += my * (f.walkSpd * 0.68);
      if (p.sprinting && world.tick % 6 === 0) spawnDust(world, p.x, p.y, p.face);
      if (p.state === 'idle' || p.state === 'walk') p.state = (mx !== 0 || my !== 0) ? 'walk' : 'idle';
    }

    if (p.state !== 'fall' && p.state !== 'dead' && (p.z > 0 || p.vz !== 0)) {
      p.z += p.vz; p.vz -= f.grav;
      if (p.z <= 0) { p.z = 0; p.vz = 0; }
    }
    if (p.state !== 'fall' && p.state !== 'dead' && env.getPitfallAt) {
      const gap = env.getPitfallAt(p.x, p.y);
      if (gap && p.z <= 1) {
        const mid = (gap.x0 + gap.x1) * 0.5;
        const safeX = p.x < mid ? (gap.x0 - 18) : (gap.x1 + 18);
        startChasmFall(world, safeX, p.y);
      }
    }
    if (p.state !== 'fall' && p.state !== 'dead' && env.clampPlayer) env.clampPlayer(p);

    // 2. Enemies & Separation (delegated 100% to SoulfistEnemyEngine)
    EE.updateAll(world.enemies, p, {
      aiMode: world.aiMode,
      tick: world.tick,
      stage: env.stage || 1,
      maxMeleeAtk: env.maxMeleeAtk != null ? env.maxMeleeAtk : null,
      maxRangedAtk: env.maxRangedAtk != null ? env.maxRangedAtk : null,
      minX, maxX,
      projectiles: world.projectiles,
      pickups: world.pickups,
      lockedDummyPose: env.lockedDummyPose || null,
      getPitfallAt: env.getPitfallAt || null,
      stepChasmFall,
      spawnFloat: (x, y, t, c) => spawnFloat(world, x, y, t, c),
      spawnBurst: (x, y, pal, n) => spawnBurst(world, x, y, pal, n),
      spawnImpact: (x, y, st, h) => spawnImpact(world, x, y, st, h),
      playSfx: (name) => playSfx(env, name),
      applyHitToPlayer: (dmg, kbX) => applyHitToPlayer(world, dmg, kbX, env),
      setHitstop: (v) => { world.hitstop = Math.max(world.hitstop, v); },
      setShake: (t, m) => { world.shakeT = Math.max(world.shakeT, t); world.shakeMag = Math.max(world.shakeMag, m); },
      onEnemyDefeated: env.onEnemyDefeated,
      onBossPhase2: env.onBossPhase2,
      clampEnemy: env.clampEnemy || (() => {})
    });
    world.enemies = world.enemies.filter(e => !e.dead || e.deadT > 0);
    EE.resolveSeparation(p, world.enemies);

    // 3. Projectiles, Echo Cuts, Burn Zones, FX & Pickups
    // 3a. Advance projectile motion first
    for (const proj of world.projectiles) {
      if (proj.hitCd > 0) proj.hitCd--;
      if (proj.spiral) {
        proj.cx += proj.vx;
        proj.ang += 0.16;
        proj.rad += proj.radSpeed || 1.5;
        proj.x = proj.cx + Math.cos(proj.ang) * proj.rad;
        proj.y = proj.cy + Math.sin(proj.ang) * proj.rad * 0.42;
      } else {
        proj.x += proj.vx;
        if (proj.weave) proj.y = proj.baseY + Math.sin(world.tick * 0.25 + (proj.phase || 0)) * proj.weave;
        else proj.y += proj.vy;
      }
      proj.t--;
    }
    // 3b. Unified Strength-Based Projectile-vs-Projectile Clash Pass (order-independent)
    for (const pA of world.projectiles) {
      if (pA.from !== 'player' || pA.t <= 0) continue;
      for (const pB of world.projectiles) {
        if (pA.t <= 0) break;
        if (pB.from !== 'enemy' || pB.t <= 0) continue;
        const rSum = (pA.radius || 10) + (pB.radius || 10);
        if (Math.abs(pA.x - pB.x) < rSum + 4 && Math.abs(pA.y - pB.y) < Math.max(22, rSum + 4)) {
          resolveProjectileClash(world, pA, pB, env);
        }
      }
    }
    // 3c. Actor Hit Pass for surviving projectiles
    for (const proj of world.projectiles) {
      if (proj.t <= 0) continue;
      if (proj.from === 'player') {
        if (!(proj.hitCd > 0)) {
          for (const en of world.enemies) {
            if (!en.dead && Math.hypot(proj.x - en.x, proj.y - (en.y - 18)) < proj.radius + en.radius) {
              hitEnemy(en, proj.dmg, proj.poiseDmg || 35, Math.sign(proj.vx || 1) * 2.5, 0, { isSkill: true });
              proj.hitsLeft = (proj.hitsLeft || 1) - 1;
              proj.hitCd = 5;
              if (proj.hitsLeft <= 0) { proj.t = 0; break; }
            }
          }
        }
      } else {
        if (Math.hypot(proj.x - p.x, proj.y - (p.y - 16 - p.z)) < proj.radius + 11) {
          if (proj.jumpable && p.z > 14) continue;
          const dodging = (p.state === 'dodge' && p.invuln > 0);
          applyHitToPlayer(world, proj.dmg, Math.sign(proj.vx) * 2.6, env);
          if (!dodging) proj.t = 0;
        }
      }
    }
    world.projectiles = world.projectiles.filter(proj => proj.t > 0);

    for (const ec of world.echoCuts) {
      ec.t--;
      if (ec.t <= 0) {
        if (ec.style === 'swallow') {
          const r = ec.arcR || 48;
          world.slashBeams.push({ x: ec.x, y: ec.y - 18, z: 0, len: r, h: r, face: ec.face, pal: 'GOLD', life: 12, maxLife: 12, style: 'swallow' });
          spawnBurst(world, ec.x, ec.y - 18, 'GOLD', 6);
        } else {
          world.slashLines.push({ x0: ec.x - 18, y0: ec.y - 30, x1: ec.x + 18, y1: ec.y - 6, color: '#88e8ff', life: 12, maxLife: 12, width: 2 });
          spawnBurst(world, ec.x, ec.y - 18, 'CYAN', 5);
        }
        for (const en of world.enemies) {
          if (!en.dead && Math.abs(en.x - ec.x) <= ec.w && Math.abs(en.y - ec.y) <= 24) {
            hitEnemy(en, ec.dmg, 24, ec.face * 2.0, ec.style === 'swallow' ? 3.8 : 0, { isSkill: true });
          }
        }
      }
    }
    world.echoCuts = world.echoCuts.filter(ec => ec.t > 0);

    for (const bz of world.burnZones) {
      bz.t--; bz.cd--;
      if (bz.cd <= 0) {
        bz.cd = 16;
        for (const en of world.enemies) {
          if (!en.dead && en.hp > 0 && Math.abs(en.x - bz.x) <= bz.rx && Math.abs(en.y - bz.y) <= 18) hitEnemy(en, bz.dmg, 8, 0, 0, { isSkill: true });
        }
      }
    }
    world.burnZones = world.burnZones.filter(bz => bz.t > 0);
    for (const sb of world.slashBeams) sb.life--;
    world.slashBeams = world.slashBeams.filter(sb => sb.life > 0);
    for (const sl of world.slashLines) sl.life--;
    world.slashLines = world.slashLines.filter(sl => sl.life > 0);
    for (const ai of world.afterimages) ai.life--;
    world.afterimages = world.afterimages.filter(ai => ai.life > 0);

    for (const pk of world.pickups) {
      pk.t--;
      if (p.state !== 'dead' && Math.hypot(p.x - pk.x, p.y - pk.y) < 18) {
        p.hp = Math.min(p.maxHp, p.hp + 25);
        spawnFloat(world, p.x, p.y - 44, '+25 HP RAMEN!', '#88ff98');
        playSfx(env, 'flaskHeal');
        pk.t = 0;
      }
    }
    world.pickups = world.pickups.filter(pk => pk.t > 0);
    if (world.bloodstain && world.bloodstain.souls > 0 && p.state !== 'dead' && p.state !== 'fall') {
      if (Math.hypot(p.x - world.bloodstain.x, p.y - world.bloodstain.y) < 22) {
        const rec = world.bloodstain.souls;
        p.souls = (p.souls || 0) + rec;
        world.bloodstain = null;
        spawnBurst(world, p.x, p.y - 16, 'CYAN', 12);
        spawnFloat(world, p.x, p.y - 48, '+' + rec + ' SOULS RECOVERED!', '#7ce8ff');
        playSfx(env, 'levelUp');
      }
    }
    for (const v of world.vfx) { if (v.vx) v.x += v.vx; if (v.vy) { v.y += v.vy; v.vy += 0.12; } v.t--; }
    world.vfx = world.vfx.filter(v => v.t > 0);
    for (const fl of world.floats) { fl.y -= 0.45; fl.t--; }
    world.floats = world.floats.filter(fl => fl.t > 0);
    return true;
  }

  function bindKeyboard(world, fighters, ANIMS, env) {
    const DIR_KEYS = { a: 'L', arrowleft: 'L', d: 'R', arrowright: 'R', w: 'U', arrowup: 'U', s: 'D', arrowdown: 'D' };
    window.addEventListener('keydown', (e) => {
      if (root.SoulfistSFX) root.SoulfistSFX.unlock();
      const k = e.key.toLowerCase();
      if (['arrowup','arrowdown','arrowleft','arrowright',' '].includes(k)) e.preventDefault();
      if (world.keys[k]) return;
      world.keys[k] = true;
      const p = world.player;
      if (!world.paused) {
        if (DIR_KEYS[k]) {
          const dir = DIR_KEYS[k];
          if ((dir === 'L' || dir === 'R') && p.lastTapDir === dir && (world.tick - p.lastTapT) <= 14 && p.state !== 'hurt' && p.state !== 'drink' && p.state !== 'fall') {
            p.sprinting = true;
            p.sprintT = 0;
            spawnDust(world, p.x, p.y, dir === 'R' ? 1 : -1);
            playSfx(env, 'dash');
          }
          if (dir === 'L' || dir === 'R') { p.lastTapDir = dir; p.lastTapT = world.tick; }
          world.dirHistory.push({ dir, t: world.tick });
          if (world.dirHistory.length > 24) world.dirHistory.shift();
        }
        if (k === 'j') handleJButton(world, fighters, ANIMS, env);
        if (k === 'i') useSoulFlask(world, env);
        if (k === 'shift' || k === 'l') startDodge(world, fighters, env);
        if (k === 'k' || k === ' ') {
          if (p.z <= 0 && p.state !== 'hurt' && p.state !== 'drink' && p.state !== 'fall' && p.state !== 'dead' && p.state !== 'dodge' && p.state !== 'atk' && p.state !== 'skill' && !p.ultMode) {
            p.vz = fighters[world.curChar].jumpVz;
            p.bufferedJump = 0;
            playSfx(env, 'jump');
          } else if (p.state === 'hurt' || p.state === 'dodge' || p.state === 'atk' || p.state === 'skill') {
            p.bufferedJump = 6;
          }
        }
      }
      if (k === 'm' && env.onToggleMute) env.onToggleMute();
      if (k === 'q' && !world.paused && env.onSwapChar) {
        const idx = (PLAYABLE_IDS.indexOf(world.curChar) + 1) % PLAYABLE_IDS.length;
        env.onSwapChar(PLAYABLE_IDS[idx]);
      }
      if (env.onExtraKey) env.onExtraKey(k);
    });
    window.addEventListener('keyup', (e) => { world.keys[e.key.toLowerCase()] = false; });
  }

  const api = {
    PLAYABLE_IDS,
    buildFighters,
    createWorld,
    getSkillLv,
    setAllSkillLevels,
    skillScale,
    getStrMult,
    getPoiseMult,
    FLOW_MAX_LV,
    getChiRegenPerSec,
    getPlayerProjectileStrength,
    resolveProjectileClash,
    stepChasmFall,
    startChasmFall,
    spawnFloat,
    spawnBurst,
    spawnImpact,
    spawnDust,
    detectMotion,
    applyHitToEnemy,
    applyHitToPlayer,
    startNormalAttack,
    startDodge,
    useSoulFlask,
    startSkillObj,
    handleJButton,
    stepWorld,
    bindKeyboard
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.SoulfistCombat = api;
})(typeof window !== 'undefined' ? window : globalThis);
