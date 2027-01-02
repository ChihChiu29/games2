/* ============================================================================
 * SOUL FIST — Unified Enemy Template & Archetype Registry (tests/enemy_engine.js)
 *
 * ARCHITECTURE:
 *   - EnemyBase is the SINGLE universal template for ALL enemies (mobs, elites,
 *     and bosses). It owns:
 *       1. Strict Soulslike Poise (POI) & hit reactions (`takeHit`)
 *       2. Immovable poised body-separation (`resolveSeparation`)
 *       3. Universal 3-phase attack state machine (`update`)
 *       4. Deferred Phase-2 / Enrage thresholds (never cancels an attack)
 *       5. Overhead bars, hitboxes, Boss HUD, projectiles & pickups (`draw*`)
 *   - Every individual enemy in SPECS is purely declarative data + attack
 *     descriptors registered via `registerEnemy(kind, spec)`. No archetype can
 *     bypass EnemyBase's POI or reaction rules.
 * ============================================================================ */
(function (root) {
  'use strict';

  const SPECS = {};

  /**
   * Stage-by-stage Enemy Handicap & Scaling Table (Levels 1-5, extrapolates cleanly for 6+).
   * Early stages handicap enemies (longer windups, slower recovery, stricter attacker token caps,
   * longer poise-break windows); later stages peel those handicaps off systematically.
   */
  const STAGE_HANDICAPS = {
    1: {
      stage: 1, hpMult: 1.00, atkMult: 1.00, poiseMult: 1.00, soulsMult: 1.00,
      windupMult: 1.90, recMob: 34, recElite: 32, recBoss: 30,
      maxMeleeAtk: 1, maxRangedAtk: 1,
      poiseBrokenMob: 120, poiseBrokenElite: 90, poiseRegenDelay: 150,
      bossSlamFloor: 0.56, ramenDropMult: 1.00, flasks: 2, elitePhase2Combo: false
    },
    2: {
      stage: 2, hpMult: 1.30, atkMult: 1.18, poiseMult: 1.15, soulsMult: 1.35,
      windupMult: 1.72, recMob: 28, recElite: 26, recBoss: 24,
      maxMeleeAtk: 2, maxRangedAtk: 1,
      poiseBrokenMob: 105, poiseBrokenElite: 80, poiseRegenDelay: 130,
      bossSlamFloor: 0.60, ramenDropMult: 0.80, flasks: 2, elitePhase2Combo: false
    },
    3: {
      stage: 3, hpMult: 1.68, atkMult: 1.38, poiseMult: 1.32, soulsMult: 1.80,
      windupMult: 1.55, recMob: 24, recElite: 22, recBoss: 20,
      maxMeleeAtk: 2, maxRangedAtk: 2,
      poiseBrokenMob: 95, poiseBrokenElite: 74, poiseRegenDelay: 115,
      bossSlamFloor: 0.64, ramenDropMult: 0.70, flasks: 3, elitePhase2Combo: false
    },
    4: {
      stage: 4, hpMult: 2.15, atkMult: 1.60, poiseMult: 1.52, soulsMult: 2.40,
      windupMult: 1.42, recMob: 20, recElite: 18, recBoss: 17,
      maxMeleeAtk: 3, maxRangedAtk: 2,
      poiseBrokenMob: 85, poiseBrokenElite: 68, poiseRegenDelay: 100,
      bossSlamFloor: 0.68, ramenDropMult: 0.60, flasks: 3, elitePhase2Combo: true
    },
    5: {
      stage: 5, hpMult: 2.75, atkMult: 1.85, poiseMult: 1.75, soulsMult: 3.20,
      windupMult: 1.30, recMob: 16, recElite: 15, recBoss: 14,
      maxMeleeAtk: 3, maxRangedAtk: 2,
      poiseBrokenMob: 75, poiseBrokenElite: 62, poiseRegenDelay: 85,
      bossSlamFloor: 0.72, ramenDropMult: 0.50, flasks: 3, elitePhase2Combo: true
    }
  };

  function getStageConfig(stage) {
    const s = Math.max(1, Math.floor(stage || 1));
    if (STAGE_HANDICAPS[s]) return STAGE_HANDICAPS[s];
    const base = STAGE_HANDICAPS[5];
    const extra = s - 5;
    return Object.assign({}, base, {
      stage: s,
      hpMult: +(base.hpMult * Math.pow(1.26, extra)).toFixed(2),
      atkMult: +(base.atkMult * Math.pow(1.16, extra)).toFixed(2),
      poiseMult: +(base.poiseMult * Math.pow(1.12, extra)).toFixed(2),
      soulsMult: +(base.soulsMult * Math.pow(1.32, extra)).toFixed(2)
    });
  }

  function registerEnemy(kind, spec) {
    SPECS[kind] = Object.assign({
      name: kind,
      shortName: kind,
      tier: 'MOB',
      tierCode: 'T1',
      souls: 40,
      hp: 120,
      poise: 80,
      spd: 1.0,
      dmg: 14,
      radius: 13,
      atkRange: 64,
      reach: 44,
      scale: 1.0,
      isRanged: false,
      isElite: false,
      isBoss: false,
      shield: false,
      disguise: false,
      ramenDropChance: null,
      walkPoses: ['idle', 'walk'],
      attacks: {},
      selectAttack: null,
      note: ''
    }, spec);
    return SPECS[kind];
  }

  /* ==========================================================================
   * UNIVERSAL ENEMY TEMPLATE (`EnemyBase`)
   * ========================================================================== */
  class EnemyBase {
    constructor(kind, x, y, opts) {
      const o = opts || {};
      const resolvedKind = SPECS[kind] ? kind : 'EN_NEON_BRUISER';
      const def = SPECS[resolvedKind];
      const allowDisguise = o.allowDisguise !== undefined ? o.allowDisguise : true;

      this.kind = resolvedKind;
      this.spec = def;
      this.name = o.shortName ? def.shortName : def.name;
      this.x = x; this.y = y; this.z = 0;
      this.vx = 0; this.vy = 0; this.vz = 0;
      this.face = o.face !== undefined ? o.face : -1;

      const stageCfg = getStageConfig(o.stage || 1);
      const statScale = o.statScale || 1.0;
      this.stage = stageCfg.stage;
      this.stageCfg = stageCfg;
      this.tierCode = def.tierCode || (def.isBoss ? 'T5' : (def.isElite ? 'T4' : 'T1'));
      this.souls = Math.round((def.souls || (def.isBoss ? 800 : (def.isElite ? 300 : 40))) * stageCfg.soulsMult);

      this.hp = Math.round(def.hp * stageCfg.hpMult * statScale); this.maxHp = this.hp;
      this.poise = Math.round(def.poise * stageCfg.poiseMult * statScale); this.maxPoise = this.poise;
      this.poiseBroken = false;
      this.poiseDelay = 0;
      this.outOfCombatT = 0;

      // Tactical Soulslike pacing: slower readable enemy walk (0.62x) & harsh 2-3 hit damage (no cheap 1-shots)
      this.spd = +(def.spd * 0.62).toFixed(3);
      this.dmg = Math.round(def.dmg * 1.75 * stageCfg.atkMult * (1 + (statScale - 1) * 0.45));
      this.radius = def.radius; this.atkRange = def.atkRange;
      this.scale = def.scale || 1.0;

      this.state = (def.disguise && allowDisguise) ? 'disguise' : 'idle';
      this.pose = 'idle';
      this.stateT = 0;
      this.spawnMode = null;
      this.spawnDelay = 0;
      this.spawnTargetX = x;
      this.spawnLandT = 0;
      if (o.entrance === 'drop') {
        this.state = 'spawn';
        this.spawnMode = 'drop';
        this.spawnDelay = o.spawnDelay || 0;
        this.z = def.isBoss ? 150 : (def.isElite ? 135 : 118);
        this.vz = 0;
        this.pose = 'windup';
      } else if (o.entrance === 'enter_right' || o.entrance === 'enter_left') {
        this.state = 'spawn';
        this.spawnMode = 'stride';
        this.spawnDelay = o.spawnDelay || 0;
        this.spawnTargetX = o.spawnTargetX !== undefined ? o.spawnTargetX : x;
        this.x = o.spawnStartX !== undefined
          ? o.spawnStartX
          : (o.entrance === 'enter_right' ? this.spawnTargetX + 96 : this.spawnTargetX - 96);
        this.face = o.entrance === 'enter_right' ? -1 : 1;
        this.stateT = 75;
      }
      this.cd = o.cd !== undefined ? o.cd : 24;
      this.atkKind = 'primary';
      this.curAttack = null;
      this.hitPlayer = false;
      this.flash = 0;
      this.hitShakeT = 0;
      this.hitShakeMag = 0;
      this.bounced = false;
      this.wallBounced = false;
      this.bowlCd = 0;

      this.enraged = false; this.pendingEnrage = false;
      this.phase2 = false; this.pendingPhase2 = false;
      this.koPending = false;
      this.koTimer = 0;
      this.dead = false; this.deadT = 0;

      this.isElite = !!def.isElite;
      this.isBoss = !!def.isBoss;
      // Truly random rare ramen drop chance scaled by stage handicap (0% on Bosses)
      const baseRamen = def.ramenDropChance != null
        ? def.ramenDropChance
        : (this.isBoss ? 0 : (this.isElite ? 0.20 : 0.10));
      this.ramenDropChance = this.isBoss ? 0 : +(baseRamen * stageCfg.ramenDropMult).toFixed(3);
      this.shield = !!def.shield;
      this.fallT = 0;
      this.fallRespawnX = this.x;
      this.fallRespawnY = this.y;
    }

    /** True while enemy has active POI armor and must completely ignore hits. */
    isPoised() {
      return !this.dead && this.hp > 0 && this.poise > 0 && !this.poiseBroken;
    }

    /** True only when enemy can be pulled/vortexed/launched by player moves. */
    canDisplace() {
      return !this.dead && !this.isBoss && !this.isPoised();
    }

    getAttackReach() {
      if (this.curAttack && this.curAttack.reach !== undefined) return this.curAttack.reach;
      return this.spec.reach || 44;
    }

    chooseAttack(dx) {
      const def = this.spec;
      const atkId = def.selectAttack ? def.selectAttack(this, dx) : Object.keys(def.attacks)[0];
      const atk = (def.attacks && def.attacks[atkId]) || {
        windupPose: 'windup', activePose: 'slam', reach: def.reach || 44
      };
      this.atkKind = atkId || 'primary';
      this.curAttack = atk;
      this.state = 'atk_windup';
      const baseWindup = atk.windupT || (this.isBoss ? 24 : 20);
      const wMult = this.stageCfg ? this.stageCfg.windupMult : 1.0;
      this.stateT = Math.max(12, Math.round(baseWindup * wMult));
      this.pose = atk.windupPose || 'windup';
    }

    /**
     * IRONCLAD UNIVERSAL HIT & POISE HANDLER (ALL ENEMIES — MOBS, ELITES & BOSSES):
     *   1. While `this.isPoised()`: enemy COMPLETELY IGNORES the attack:
     *      ZERO stagger, ZERO launch, ZERO knockback, ZERO white flash,
     *      ZERO movement, ZERO attack cancellation — ONLY tactile armor feedback
     *      (2f micro-hitstop, visual-only ±1.5px tremor, metallic contact spark & CLANK SFX).
     *   2. Once `this.poise` reaches `0`: `POISE BREAK!` triggers tiered hitstop,
     *      hit-vibration, white flash, shake, knockback & launch (non-bosses).
     *      Stays 100% vulnerable through the delay gap AND gradual refill until 100%!
     */
    takeHit(dmg, poiseDmg, kbX, launchVz, env) {
      if (this.dead || this.state === 'spawn' || this.state === 'fall') return;
      const player = env.player;
      const vfxPal = env.vfxPal || 'VIOLET';
      const aiMode = env.aiMode || 'active';
      const hitX = env.hitX !== undefined
        ? env.hitX
        : (this.x + Math.sign(player.x - this.x || -1) * Math.min(12, this.radius * 0.6));
      const hitY = env.hitY !== undefined ? env.hitY : (this.y - 20 - this.z);
      const heavy = env.heavy !== undefined
        ? !!env.heavy
        : (dmg >= 24 || launchVz > 0 || Math.abs(kbX) >= 2.8);

      if (this.state === 'disguise') this.state = 'idle';

      const hittingFront = (player.x < this.x && this.face === -1) || (player.x > this.x && this.face === 1);
      if (this.shield && hittingFront && poiseDmg < 50) {
        dmg = Math.max(4, Math.round(dmg * 0.35));
        env.spawnFloat(this.x, this.y - 36, 'GUARD', '#9cf');
      }

      const wasBroken = this.poise <= 0 || this.poiseBroken;
      const wasKoPending = this.koPending;
      this.outOfCombatT = 0;
      const isCrit = wasBroken && !wasKoPending && this.hp > 0;
      if (isCrit) dmg = Math.max(1, Math.round(dmg * 1.5));
      this.hp = Math.max(0, this.hp - dmg);
      this.poise = Math.max(0, this.poise - poiseDmg);

      // Tactical Chi economy: +5 Chi on normal melee hits only (0 on skill hits so skills can't self-fund)
      if (!env.isSkill) player.chi = Math.min(player.maxChi, player.chi + 5);
      if (!player.ultMode) player.ult = Math.min(player.maxUlt, player.ult + 3);
      player.comboCount++;
      player.comboTimer = 95;
      env.spawnBurst(hitX, hitY, isCrit ? 'GOLD' : vfxPal, (this.poise <= 0 || this.hp <= 0) ? (heavy ? 8 : 5) : 3);
      env.spawnFloat(this.x, this.y - 38 - this.z, isCrit ? (dmg + '!') : String(dmg), (this.poise <= 0 || this.hp <= 0) ? '#ffea70' : '#fff');

      // Arcade beat-'em-up 0-HP deferred KO (corpse-juggle / Super completion):
      // At 0 HP, enemy stays targetable & juggleable until the combo/juggle/Super ends
      // and they settle on the floor — zero per-move non-lethal hacks needed!
      if (this.hp <= 0) {
        if (!wasKoPending) this.koTimer = 300; // 5-second hard cap so 0-HP juggle can never be infinite
        this.koPending = true;
        this.poise = 0;
        this.poiseBroken = true;
        this.bounced = false;
        this.wallBounced = false;
        this.curAttack = null;
        this.flash = heavy ? 8 : 6;
        this.state = 'hurt';
        this.pose = 'hurt';
        this.stateT = player.ultMode ? 24 : (heavy || launchVz > 0 ? 28 : 20);
        this.vx = kbX * (this.isBoss ? 0.85 : 1.15);
        if (launchVz > 0) {
          this.vz = this.z > 4 ? Math.max(launchVz * 0.82, 2.8) : launchVz;
        } else if (this.z > 4) {
          this.vz = Math.max(this.vz, 2.4);
        } else if (!wasKoPending && !player.ultMode && heavy) {
          this.vz = 3.2;
        }
        if (!wasKoPending && !player.ultMode) {
          this.hitShakeT = 9; this.hitShakeMag = 3;
          env.setHitstop(this.isBoss || this.isElite ? 9 : 7);
          env.setShake(8, this.isBoss ? 4 : 3);
          if (env.spawnImpact) env.spawnImpact(hitX, hitY, 'ko', true);
          if (env.playSfx) env.playSfx('ko');
        } else {
          this.hitShakeT = heavy ? 7 : 4;
          this.hitShakeMag = heavy ? 2.5 : 1.5;
          env.setHitstop(heavy ? 6 : 3);
          env.setShake(heavy ? 5 : 2, heavy ? 3 : 1);
          if (env.spawnImpact) env.spawnImpact(hitX, hitY, heavy ? 'heavy' : 'light', heavy);
          if (env.playSfx) env.playSfx(heavy ? 'hitHeavy' : 'hitLight');
        }
        return;
      }

      // Queue Phase-2 / Enrage cleanly so it NEVER interrupts an in-progress attack
      if (this.isBoss && !this.phase2 && !this.pendingPhase2 && this.hp <= this.maxHp * 0.5) {
        this.pendingPhase2 = true;
      }
      if (this.isElite && !this.enraged && !this.pendingEnrage && this.hp <= this.maxHp * 0.5) {
        this.pendingEnrage = true;
      }

      // POISED: completely ignore the hit (ZERO stagger/launch/kb/move/attack-cancel).
      // Provide ONLY tactile steel-armor feedback (2f micro-hitstop + visual tremor + CLANK).
      if (this.isPoised()) {
        this.hitShakeT = 3;
        this.hitShakeMag = 1.5;
        env.setHitstop(2);
        if (env.spawnImpact) env.spawnImpact(hitX, hitY, 'armor', heavy);
        if (env.playSfx) env.playSfx('armorClank');
        return;
      }

      // POISE BROKEN: full stagger, flash, tiered hitstop, vibration, shake, knockback & launch.
      // Enemy stays vulnerable through the stage's recovery delay gap AND until poise refills to 100%!
      const sc = this.stageCfg || getStageConfig(1);
      const breakDelay = this.isBoss
        ? Math.round(sc.poiseBrokenElite * 0.84)
        : (this.isElite ? sc.poiseBrokenElite : sc.poiseBrokenMob);
      this.poise = 0;
      this.poiseBroken = true;
      this.bounced = false;
      this.wallBounced = false;
      this.poiseDelay = !wasBroken ? breakDelay : Math.max(this.poiseDelay, Math.round(breakDelay * 0.5));
      this.flash = heavy ? 8 : 6;
      this.state = 'hurt';
      this.pose = 'hurt';
      this.curAttack = null;
      this.stateT = this.isBoss ? 28 : (this.isElite ? 32 : 34);
      this.vx = kbX * (this.isBoss ? 0.65 : 1.08);
      if (launchVz > 0 && !this.isBoss) {
        // Keep juggle height fresh if already airborne
        this.vz = this.z > 4 ? Math.max(launchVz * 0.82, 2.8) : launchVz;
      } else if (this.z > 4 && !this.isBoss) {
        // Mid-air juggle pop on light hits!
        this.vz = Math.max(this.vz, 2.4);
      }
      if (!wasBroken) {
        this.hitShakeT = 10; this.hitShakeMag = 3;
        env.setHitstop(this.isBoss || this.isElite ? 10 : 8);
        env.setShake(10, this.isBoss ? 5 : 3);
        env.spawnBurst(hitX, hitY, 'GOLD', 10);
        if (env.spawnImpact) env.spawnImpact(hitX, hitY, 'break', true);
        if (env.playSfx) env.playSfx('poiseBreak');
        env.spawnFloat(this.x, this.y - 54 - this.z, 'POISE BREAK!', '#ffea70');
      } else {
        this.hitShakeT = heavy ? 7 : 4;
        this.hitShakeMag = heavy ? 2.5 : 1.5;
        env.setHitstop(heavy ? 7 : 4);
        env.setShake(heavy ? 6 : 2, heavy ? 3 : 1);
        if (env.spawnImpact) env.spawnImpact(hitX, hitY, heavy ? 'heavy' : 'light', heavy);
        if (env.playSfx) env.playSfx(heavy ? 'hitHeavy' : 'hitLight');
      }
    }

    /** Finalize KO once a 0-HP enemy finishes being combo'd / juggled / Super'd and settles (or falls into a chasm). */
    finishKO(env, opts) {
      if (this.dead) return;
      const fromPitfall = !!(opts && opts.fromPitfall);
      this.hp = 0;
      this.koPending = false;
      this.dead = true;
      this.deadT = fromPitfall ? 0 : 36;
      this.state = 'down';
      this.pose = 'down';
      this.poise = 0;
      this.poiseBroken = true;
      if (!fromPitfall && env.playSfx) env.playSfx('ko');
      if (!fromPitfall && this.ramenDropChance > 0 && env.pickups && Math.random() < this.ramenDropChance) {
        env.pickups.push({ kind: 'ramen', x: this.x, y: this.y, t: 600 });
        env.spawnFloat(this.x, this.y - 48, 'HEAL RAMEN!', '#88ff98');
      }
      if (env.onEnemyDefeated) env.onEnemyDefeated(this);
    }

    /** Unified pitfall/chasm hazard check — same getPitfallAt() rule as the player. */
    _checkPitfall(env) {
      if (this.dead || this.state === 'fall' || this.state === 'spawn' || this.state === 'disguise') return false;
      if (!env.getPitfallAt || this.z > 1) return false;
      const gap = env.getPitfallAt(this.x, this.y);
      if (!gap) return false;
      if (this.isBoss) {
        // Bosses vault back onto the nearest safe ledge rather than trivial ring-out cheese
        const mid = (gap.x0 + gap.x1) * 0.5;
        this.x = this.x < mid ? gap.x0 - 10 : gap.x1 + 10;
        this.vz = 3.2;
        return false;
      }
      this.state = 'fall';
      this.pose = 'hurt';
      this.curAttack = null;
      this.koPending = false;
      this.fallT = 38;
      this.fallRespawnX = gap.x0 - 18;
      this.fallRespawnY = this.y;
      this.vx = Math.max(-0.8, Math.min(0.8, (this.vx || this.face * 0.45) * 0.35));
      this.vz = -1.2;
      env.spawnBurst(this.x, this.y - 6, 'GOLD', 6);
      env.spawnFloat(this.x, this.y - 36, 'RING OUT!!', '#ffea70');
      if (env.playSfx) env.playSfx('ko');
      return true;
    }

    /** Gradually recover broken poise after the vulnerability gap; also slow partial poise regen out of combat. */
    _tickPoiseRecovery(env) {
      if (this.dead || this.hp <= 0) return;
      if (!this.poiseBroken) {
        if (this.poise < this.maxPoise) {
          this.outOfCombatT = (this.outOfCombatT || 0) + 1;
          if (this.outOfCombatT >= 240) {
            this.poise = Math.min(this.maxPoise, this.poise + this.maxPoise / 180);
          }
        }
        return;
      }
      if (this.state === 'hurt' || this.z > 0) return;
      if (this.poiseDelay > 0) {
        this.poiseDelay--;
        return;
      }
      const sc = this.stageCfg || getStageConfig(1);
      const refillFrames = Math.max(60, Math.round((sc.poiseRegenDelay || 115) * (this.isBoss ? 0.80 : 1.0)));
      const rate = this.maxPoise / refillFrames;
      this.poise = Math.min(this.maxPoise, this.poise + rate);
      if (this.poise >= this.maxPoise) {
        this.poise = this.maxPoise;
        this.poiseBroken = false;
        this.poiseDelay = 0;
        if (env && env.spawnFloat) env.spawnFloat(this.x, this.y - 48, 'POISE UP', '#ffea70');
      }
    }

    _triggerPendingPhase(env) {
      if (this.pendingPhase2 && !this.phase2) {
        this.pendingPhase2 = false; this.phase2 = true;
        this.poise = this.maxPoise; this.poiseBroken = false;
        this.state = 'roar'; this.pose = 'roar'; this.stateT = 36;
        if (env.onBossPhase2) env.onBossPhase2(this);
        env.setShake(14, 4);
        env.spawnBurst(this.x, this.y - 28, 'CYAN', 12);
        return true;
      }
      if (this.pendingEnrage && !this.enraged) {
        this.pendingEnrage = false; this.enraged = true;
        this.poise = this.maxPoise; this.poiseBroken = false;
        this.state = 'roar'; this.pose = 'roar'; this.stateT = 32;
        env.spawnFloat(this.x, this.y - 52, 'ENRAGED!', '#ff6840');
        return true;
      }
      return false;
    }

    update(player, env) {
      const aiMode = env.aiMode || 'active';
      const tick = env.tick || 0;

      if (this.flash > 0) this.flash--;
      if (this.hitShakeT > 0) this.hitShakeT--;
      if (this.bowlCd > 0) this.bowlCd--;

      // Unified chasm fall state (shares exact physics with Player via env.stepChasmFall)
      if (this.state === 'fall') {
        const done = env.stepChasmFall
          ? env.stepChasmFall(this, tick)
          : ((this.x += this.vx), (this.z += this.vz), (this.vz -= 0.24), (tick % 6 === 0 && (this.face = -this.face)), (--this.fallT <= 0));
        if (done) {
          if (aiMode === 'dummy') {
            this.x = this.fallRespawnX; this.y = this.fallRespawnY;
            this.z = 0; this.vx = 0; this.vz = 0;
            this.state = 'idle'; this.pose = 'idle';
          } else {
            this.finishKO(env, { fromPitfall: true });
          }
        }
        return;
      }

      if (this.z > 0 || this.vz !== 0) {
        const prevVz = this.vz;
        this.z += this.vz; this.vz -= 0.28;
        if (this.z <= 0) {
          this.z = 0;
          if (!this.dead && this.state === 'hurt' && !this.isBoss && !this.bounced && prevVz <= -2.3) {
            // Chunky beat-'em-up ground bounce (stays juggleable!)
            this.vz = Math.min(3.4, -prevVz * 0.48);
            this.bounced = true;
            this.stateT = Math.max(this.stateT, 20);
            env.spawnBurst(this.x, this.y - 2, 'GOLD', 5);
            if (env.spawnImpact) env.spawnImpact(this.x, this.y - 2, 'bounce', false);
            if (env.playSfx) env.playSfx('bounce');
            env.setShake(3, 1);
          } else {
            this.vz = 0;
          }
        }
      }
      if (this.dead) { this.x += this.vx; this.vx *= 0.88; this.deadT--; return; }

      // Natural entrance animations (drop-in from rooftop/sky or stride in from off-screen)
      if (this.state === 'spawn') {
        if (this.spawnDelay > 0) { this.spawnDelay--; return; }
        if (this.spawnMode === 'drop') {
          if (this.z > 0) {
            this.vz -= 0.34;
            this.z += this.vz;
            if (this.z <= 0) {
              this.z = 0; this.vz = 0;
              this.pose = 'hurt';
              this.spawnLandT = this.isBoss ? 22 : (this.isElite ? 16 : 10);
              env.spawnBurst(this.x, this.y - 4, this.isBoss ? 'CYAN' : 'GOLD', this.isBoss ? 14 : (this.isElite ? 10 : 6));
              if (env.spawnImpact) env.spawnImpact(this.x, this.y - 2, 'bounce', this.isBoss || this.isElite);
              if (env.playSfx) env.playSfx(this.isBoss || this.isElite ? 'hitHeavy' : 'bounce');
              env.setShake(this.isBoss ? 14 : (this.isElite ? 8 : 4), this.isBoss ? 5 : (this.isElite ? 3 : 1));
            }
          } else {
            this.spawnLandT--;
            if (this.spawnLandT <= 0) {
              this.state = 'idle';
              this.pose = 'idle';
              this.face = player.x >= this.x ? 1 : -1;
            }
          }
          return;
        }
        if (this.spawnMode === 'stride') {
          const dtx = this.spawnTargetX - this.x;
          const step = Math.max(1.4, this.spd * 1.45);
          const wp = this.spec.walkPoses || ['idle', 'walk'];
          this.pose = wp[(tick >> 2) % wp.length];
          this.face = dtx >= 0 ? 1 : -1;
          this.stateT--;
          if (Math.abs(dtx) <= step + 2 || this.stateT <= 0) {
            this.x = this.spawnTargetX;
            this.state = 'idle';
            this.pose = 'idle';
            this.face = player.x >= this.x ? 1 : -1;
          } else {
            this.x += Math.sign(dtx) * step;
          }
          return;
        }
        this.state = 'idle';
      }

      // 0-HP deferred KO state: stays targetable & juggleable while combo/juggle/Super continues,
      // then finalizes KO (or refills in DUMMY mode) once grounded & out of hitstun/Super —
      // OR when the 5-second hard cap (koTimer <= 0) expires so corpse-juggles are never infinite.
      if (this.hp <= 0) {
        this.x += this.vx;
        if (!this.isBoss && !this.wallBounced && Math.abs(this.vx) >= 2.6 &&
            env.minX !== undefined && env.maxX !== undefined &&
            (this.x <= env.minX + 4 || this.x >= env.maxX - 4)) {
          this.x = Math.max(env.minX + 4, Math.min(env.maxX - 4, this.x));
          this.wallBounced = true;
          this.vx = -this.vx * 0.65;
          this.vz = Math.max(this.vz, 3.0);
          this.stateT = Math.max(this.stateT, 22);
          env.spawnFloat(this.x, this.y - 44 - this.z, 'WALL BOUNCE!', '#7ce8ff');
          if (env.spawnImpact) env.spawnImpact(this.x, this.y - 18 - this.z, 'bounce', true);
          if (env.playSfx) env.playSfx('bounce');
          env.setShake(5, 2);
        }
        this.vx *= 0.86;
        if (this.stateT > 0) this.stateT--;
        if (this.koTimer > 0) this.koTimer--;
        env.clampEnemy(this);
        if (this._checkPitfall(env)) return;
        const comboDone = this.stateT <= 0 && this.z <= 0 && this.vz <= 0;
        const capExpired = this.koTimer <= 0;
        if ((comboDone || capExpired) && !player.ultMode) {
          if (aiMode === 'dummy') {
            this.hp = this.maxHp;
            this.poise = this.maxPoise;
            this.poiseBroken = false;
            this.koPending = false;
            this.koTimer = 0;
            this.state = 'idle';
            env.spawnFloat(this.x, this.y - 52, 'DUMMY REFILL', '#7ce8ff');
          } else {
            this.finishKO(env);
          }
        }
        return;
      }
      this._tickPoiseRecovery(env);

      const dx = player.x - this.x;
      const dy = player.y - this.y;
      const dist = Math.hypot(dx, dy);

      // Dummy sandbox mode: never attacks, still obeys strict poise & hurt recovery
      if (aiMode === 'dummy') {
        this.x += this.vx; this.vx *= 0.84;
        if (this.state === 'hurt') {
          this.stateT--;
          if (this.stateT <= 0 && this.z <= 0) {
            this.state = 'idle';
          }
        } else if (this.state === 'roar') {
          this.stateT--;
          if (this.stateT <= 0) this.state = 'idle';
        } else {
          if (this._triggerPendingPhase(env)) { env.clampEnemy(this); return; }
          this.face = dx >= 0 ? 1 : -1;
          this.pose = env.lockedDummyPose || 'idle';
        }
        env.clampEnemy(this);
        return;
      }

      if (this.state === 'disguise') {
        this.pose = 'idle';
        if (dist < 95) {
          this.state = 'idle';
          this.vz = 2.8;
          env.spawnFloat(this.x, this.y - 44, 'MIMIC AMBUSH!', '#ffea70');
          env.spawnBurst(this.x, this.y - 18, 'CYAN', 6);
          if (env.playSfx) env.playSfx('bounce');
        }
        return;
      }

      if (this.state === 'hurt' || this.state === 'roar') {
        this.x += this.vx;
        // Wall-bounce off arena edges when launched hard!
        if (this.state === 'hurt' && !this.isBoss && !this.wallBounced && Math.abs(this.vx) >= 2.6 &&
            env.minX !== undefined && env.maxX !== undefined &&
            (this.x <= env.minX + 4 || this.x >= env.maxX - 4)) {
          this.x = Math.max(env.minX + 4, Math.min(env.maxX - 4, this.x));
          this.wallBounced = true;
          this.vx = -this.vx * 0.65;
          this.vz = Math.max(this.vz, 3.0);
          this.stateT = Math.max(this.stateT, 26);
          env.spawnFloat(this.x, this.y - 44 - this.z, 'WALL BOUNCE!', '#7ce8ff');
          if (env.spawnImpact) env.spawnImpact(this.x, this.y - 18 - this.z, 'bounce', true);
          if (env.playSfx) env.playSfx('bounce');
          env.setShake(5, 2);
        }
        this.vx *= 0.86;
        this.stateT--;
        if (this.stateT <= 0 && (this.state !== 'hurt' || this.z <= 0)) {
          this.state = 'idle';
        }
        env.clampEnemy(this);
        this._checkPitfall(env);
        return;
      }

      if (this.state === 'atk_windup') {
        this.stateT--;
        if (this.stateT <= 0) {
          const atk = this.curAttack || {};
          this.state = 'atk_active';
          this.hitPlayer = false;
          const baseActive = atk.activeT || (this.isBoss ? 24 : (this.isElite ? 22 : 20));
          this.stateT = Math.round(baseActive * 1.28);
          this.pose = atk.activePose || 'slam';
          if (atk.lungeVx) this.vx = this.face * atk.lungeVx * 0.72;
          if (atk.shake) env.setShake(atk.shake[0], atk.shake[1]);
          if (atk.burst) {
            env.spawnBurst(this.x + this.face * atk.burst.dx, this.y + atk.burst.dy, atk.burst.pal, atk.burst.count);
          }
          if (atk.spawnProjectiles && env.projectiles) {
            atk.spawnProjectiles(this, env.projectiles);
          }
        }
        return;
      }

      if (this.state === 'atk_active') {
        this.x += this.vx; this.vx *= 0.88;
        this.stateT--;
        const reach = this.getAttackReach();
        if (!this.hitPlayer && Math.abs(player.y - this.y) < (this.isBoss ? 24 : 18) &&
            (player.x - this.x) * this.face > -10 && (player.x - this.x) * this.face < reach &&
            player.z < (this.isBoss ? 24 : 18)) {
          this.hitPlayer = true;
          let hitDmg = this.dmg;
          if (this.isBoss && player.maxHp) {
            const floor = (this.stageCfg && this.stageCfg.bossSlamFloor) || 0.26;
            hitDmg = Math.max(hitDmg, Math.round(player.maxHp * floor));
          }
          env.applyHitToPlayer(hitDmg, this.face * (this.isBoss ? 3.8 : 2.8));
        }
        if (this.stateT <= 0) {
          const atk = this.curAttack || {};
          this.state = 'atk_recover';
          this.stateT = atk.recoverT || (this.isBoss ? 18 : (this.isElite ? 16 : 14));
        }
        env.clampEnemy(this);
        this._checkPitfall(env);
        return;
      }

      if (this.state === 'atk_recover') {
        this.x += this.vx; this.vx *= 0.80;
        this.stateT--;
        if (this.stateT <= 0) {
          this.state = 'idle';
          this.curAttack = null;
          const sc = this.stageCfg || getStageConfig(1);
          const baseCd = this.isBoss ? sc.recBoss : (this.isElite ? sc.recElite : sc.recMob);
          const enrageMult = (this.phase2 || this.enraged) ? 0.72 : 1.0;
          this.cd = aiMode === 'atk_loop' ? 16 : Math.max(10, Math.round(baseCd * enrageMult));
        }
        env.clampEnemy(this);
        this._checkPitfall(env);
        return;
      }

      // Pause chasing/attacking while player is playing death animation
      if (player.state === 'dead') {
        this.pose = 'idle';
        env.clampEnemy(this);
        return;
      }

      // Idle: trigger queued Phase-2 / Enrage cleanly only when not mid-attack
      if (this._triggerPendingPhase(env)) { env.clampEnemy(this); return; }

      this.face = dx >= 0 ? 1 : -1;
      if (this.cd > 0) this.cd--;
      if (aiMode === 'atk_loop') {
        this.pose = 'idle';
        if (this.cd <= 0) this.chooseAttack(dx);
      } else {
        const desiredDist = this.atkRange * 0.82;
        // Pincer/Flanking AI: melee enemies alternate left/right flank slots so 1 combo can't stunlock everyone
        const useFlank = !this.isRanged && !this.isBoss && this.flankSide && Math.abs(dx) < 130;
        const targetX = useFlank ? (player.x + this.flankSide * desiredDist) : player.x;
        const targetY = useFlank ? (player.y + (this.flankYOff || 0)) : player.y;
        const moveDx = targetX - this.x;
        const moveDy = targetY - this.y;
        const canTakeToken = () => {
          if (this.isBoss || !env.atkTokens) return true;
          const t = env.atkTokens;
          if (this.spec.isRanged) {
            if (t.rangedUsed < t.rangedMax) { t.rangedUsed++; return true; }
            return false;
          }
          if (t.meleeUsed < t.meleeMax) { t.meleeUsed++; return true; }
          return false;
        };
        const inStrikePos = Math.abs(dx) <= desiredDist + 6 && Math.abs(dy) <= 14;
        if (inStrikePos && (!useFlank || Math.abs(moveDx) < 28)) {
          this.pose = 'idle';
          if (this.cd <= 0 && canTakeToken()) this.chooseAttack(dx);
        } else if (Math.abs(moveDx) > 8 || Math.abs(moveDy) > 10) {
          const wp = this.spec.walkPoses || ['idle', 'walk'];
          this.pose = wp[(tick >> 4) % wp.length];
          const stepX = Math.abs(moveDx) > 4 ? Math.sign(moveDx) * this.spd : 0;
          const nextX = this.x + stepX;
          const aheadGap = env.getPitfallAt && this.z <= 0 && stepX !== 0 ? env.getPitfallAt(nextX + Math.sign(stepX) * 6, this.y) : null;
          if (aheadGap) {
            // Leap across the chasm when chasing a player on the opposite side (can still be knocked in!)
            const playerAcross = (dx > 0 && player.x > aheadGap.x1) || (dx < 0 && player.x < aheadGap.x0);
            if (playerAcross && this.z <= 0) {
              this.vz = 4.6;
              this.vx = Math.sign(dx) * 2.15;
              this.x += this.vx;
            }
          } else {
            this.x += this.z > 0 ? (this.vx || stepX) : stepX;
          }
          if (Math.abs(moveDy) > 4) this.y += Math.sign(moveDy) * (this.spd * 0.68);
        } else {
          this.pose = 'idle';
          if (this.cd <= 0 && canTakeToken()) this.chooseAttack(dx);
        }
      }
      env.clampEnemy(this);
      this._checkPitfall(env);
    }

    draw(ctx, env) {
      if (this.state === 'spawn' && this.spawnDelay > 0) return;
      const spr = env.enemySprites[this.kind];
      if (!spr) return;
      const pData = spr.poses[this.pose] || spr.poses.idle;
      const ex = Math.round(this.x - env.ox);
      const ey = Math.round(this.y - env.oy);
      const s = this.scale || 1.0;
      const tick = env.tick || 0;

      // Readable danger telegraph during windup (bold red/gold on Elites/Bosses, subtle amber pulse on mobs)
      if (this.state === 'atk_windup') {
        const r = this.getAttackReach();
        if (this.isBoss || this.isElite) {
          ctx.fillStyle = ((tick >> 2) & 1) ? 'rgba(255,55,70,0.34)' : 'rgba(255,210,60,0.22)';
          ctx.fillRect(this.face > 0 ? ex : ex - r, ey - 10, r, 16);
        } else {
          ctx.fillStyle = ((tick >> 3) & 1) ? 'rgba(255,190,60,0.20)' : 'rgba(255,80,70,0.12)';
          ctx.fillRect(this.face > 0 ? ex : ex - r, ey - 7, r, 11);
        }
      }

      // Ground shadow (scales down when dropping in from high above; hidden when falling into abyss)
      if (this.state !== 'fall') {
        const shScale = Math.max(0.35, 1 - (this.z || 0) / 170);
        ctx.fillStyle = this.isBoss ? 'rgba(0,0,0,0.62)' : 'rgba(0,0,0,0.45)';
        const shW = Math.round(this.radius * 1.9 * shScale);
        ctx.fillRect(ex - Math.floor(shW / 2), ey - 2, shW, this.isBoss ? 6 : 4);
      }

      const pal = this.flash > 0 ? env.flashPal : spr.palette16;
      const flip = this.face < 0;
      const sc = env.getSpriteCanvas(pData.rows, pal, flip, 'E_' + this.kind + '_' + this.pose + (this.flash > 0 ? 'W' : ''));
      const dw = Math.round(sc.width * s);
      const dh = Math.round(sc.height * s);
      const rawAx = flip ? (sc.width - (pData.anchor_x || Math.floor(sc.width / 2))) : (pData.anchor_x || Math.floor(sc.width / 2));
      const ax = Math.round(rawAx * s);
      if (this.state === 'fall') {
        if (env.drawChasmFallSprite) {
          env.drawChasmFallSprite(ctx, sc, ex, ey, this.z, this.face, tick, s);
        } else {
          const drop = Math.max(0, -(this.z || 0));
          const fsc = Math.max(0.32, 1.0 - drop * 0.0085) * s;
          ctx.save();
          ctx.globalAlpha = Math.max(0.22, 1.0 - drop * 0.011);
          ctx.translate(Math.round(ex), Math.round(ey - dh * 0.5 + drop));
          ctx.rotate((tick * 0.28) * (this.face >= 0 ? 1 : -1));
          ctx.scale(fsc, fsc);
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(sc, -Math.round(sc.width / 2), -Math.round(sc.height / 2));
          ctx.restore();
        }
        return;
      }
      if (this.dead && (tick & 2)) ctx.globalAlpha = 0.45;
      // Visual-only hit-vibration during hitstop / impact (NEVER alters hitbox or physics)
      const vibPhase = env.hitstop > 0 ? env.hitstop : tick;
      const jx = this.hitShakeT > 0 ? Math.round(((vibPhase & 1) ? 1 : -1) * this.hitShakeMag) : 0;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(sc, 0, 0, sc.width, sc.height, Math.round(ex - ax + jx), Math.round(ey - dh - this.z), dw, dh);
      ctx.globalAlpha = 1;

      // Overhead HP & Poise bar for non-bosses (Boss uses top HUD bar)
      if (!this.dead && !this.isBoss) {
        const bw = this.isElite ? 44 : 26;
        const bx = ex - Math.floor(bw / 2);
        ctx.fillStyle = '#071820';
        ctx.fillRect(bx - 1, ey - dh - 10, bw + 2, 8);
        ctx.fillStyle = this.isElite ? '#ff7030' : '#e03848';
        ctx.fillRect(bx, ey - dh - 9, Math.round(bw * (this.hp / this.maxHp)), 3);
        if (!this.isPoised()) {
          ctx.fillStyle = ((tick >> 2) & 1) ? '#551822' : '#260a10';
          ctx.fillRect(bx, ey - dh - 5, bw, 2);
          if (this.poise > 0) {
            // Refilling orange-amber bar: STILL VULNERABLE until it reaches 100%!
            ctx.fillStyle = '#ff8838';
            ctx.fillRect(bx, ey - dh - 5, Math.round(bw * (this.poise / this.maxPoise)), 2);
          } else if ((tick >> 2) & 1) {
            ctx.fillStyle = '#ff4060';
            ctx.fillRect(bx, ey - dh - 5, bw, 2);
          }
        } else {
          ctx.fillStyle = '#ffea70';
          ctx.fillRect(bx, ey - dh - 5, Math.round(bw * (this.poise / this.maxPoise)), 2);
        }
      }

      if (env.showHitboxes && !this.dead) {
        ctx.strokeStyle = '#ff5868';
        ctx.strokeRect(ex - this.radius, ey - 6, this.radius * 2, 10);
        if (this.state === 'atk_active' || this.state === 'atk_windup') {
          const r = this.getAttackReach();
          ctx.strokeStyle = this.state === 'atk_active' ? '#ffea70' : 'rgba(255,234,112,0.45)';
          ctx.strokeRect(this.face > 0 ? ex : ex - r, ey - 26, r, 24);
        }
      }
    }
  }

  /* ==========================================================================
   * UNIVERSAL SEPARATION & BOSS HUD (SINGLE SOURCE OF TRUTH ACROSS ALL ARENAS)
   * ========================================================================== */
  function resolveSeparation(player, enemies) {
    const actors = [];
    if (player && !player.phasing && (player.z || 0) < 12) {
      actors.push({ e: player, isPlayer: true });
    }
    for (const en of enemies) {
      if (!en.dead && (en.z || 0) < 12 && en.state !== 'disguise' && en.state !== 'spawn' && en.state !== 'fall') {
        actors.push({ e: en, isPlayer: false });
      }
    }
    for (let i = 0; i < actors.length; i++) {
      for (let j = i + 1; j < actors.length; j++) {
        const a = actors[i].e, b = actors[j].e;
        const dx = b.x - a.x;
        const dy = (b.y - a.y) * 2.1;
        const dist = Math.hypot(dx, dy);
        const minD = (a.radius || 12) + (b.radius || 12);
        if (dist < minD && dist > 0.01) {
          const push = (minD - dist) * 0.38;
          const nx = dx / dist, ny = dy / dist;
          // Poised enemies are immovable walls against player & poise-broken knockback!
          const aPoised = !actors[i].isPlayer && (typeof a.isPoised === 'function' ? a.isPoised() : (a.poise > 0 && !a.poiseBroken));
          const bPoised = !actors[j].isPlayer && (typeof b.isPoised === 'function' ? b.isPoised() : (b.poise > 0 && !b.poiseBroken));
          const aMovable = actors[i].isPlayer || !aPoised;
          const bMovable = actors[j].isPlayer || !bPoised;
          const wA = (aMovable && !bMovable) ? 2.0 : (!aMovable && bMovable ? 0.0 : 1.0);
          const wB = (bMovable && !aMovable) ? 2.0 : (!bMovable && aMovable ? 0.0 : 1.0);
          a.x -= nx * push * wA; b.x += nx * push * wB;
          a.y -= (ny * push * wA) / 2.1; b.y += (ny * push * wB) / 2.1;
        } else if (dist <= 0.01) {
          if (actors[i].isPlayer) a.x -= 1.6;
          else if (actors[j].isPlayer) b.x += 1.6;
          else { a.x -= 1.2; b.x += 1.2; }
        }
      }
    }
  }

  function drawBossHud(ctx, enemies, env) {
    const boss = enemies.find(e => e.isBoss && !e.dead);
    if (!boss) return;
    const tick = env.tick || 0;
    const drawText = env.drawText;
    const x = env.x !== undefined ? env.x : 64;
    const y = env.y !== undefined ? env.y : 4;
    const w = env.w !== undefined ? env.w : 192;
    if (drawText) drawText(x + 2, y, boss.name + (boss.phase2 ? ' [P2]' : ''), '#ffea70');
    ctx.fillStyle = '#090b12';
    ctx.fillRect(x, y + 9, w, 12);
    ctx.fillStyle = '#d82848';
    ctx.fillRect(x + 1, y + 10, Math.round((w - 2) * (boss.hp / boss.maxHp)), 6);
    const broken = typeof boss.isPoised === 'function' ? !boss.isPoised() : (boss.poise <= 0 || boss.poiseBroken);
    if (broken) {
      ctx.fillStyle = ((tick >> 2) & 1) ? '#551822' : '#260a10';
      ctx.fillRect(x + 1, y + 17, w - 2, 3);
      if (boss.poise > 0) {
        ctx.fillStyle = '#ff8838';
        ctx.fillRect(x + 1, y + 17, Math.round((w - 2) * Math.max(0, boss.poise / boss.maxPoise)), 3);
      } else if ((tick >> 2) & 1) {
        ctx.fillStyle = '#ff4060';
        ctx.fillRect(x + 1, y + 17, w - 2, 3);
      }
    } else {
      ctx.fillStyle = '#ffea70';
      ctx.fillRect(x + 1, y + 17, Math.round((w - 2) * Math.max(0, boss.poise / boss.maxPoise)), 3);
    }
  }

  /* ==========================================================================
   * DECLARATIVE ENEMY ARCHETYPE REGISTRY (ZERO PER-KIND `if` IN ENGINE!)
   * ========================================================================== */
  registerEnemy('EN_VEND_MIMIC', {
    name: 'VENDING-MACHINE MIMIC', shortName: 'VEND MIMIC', tier: 'T1 SKIRMISHER', tierCode: 'T1', souls: 40,
    hp: 248, poise: 70, spd: 1.05, dmg: 20, radius: 13, atkRange: 98, reach: 46, scale: 1.0,
    isRanged: true, disguise: true,
    note: 'Ambush disguise -> wakes when you approach! Fires explosive soda cans at range and lunging chomp up close.',
    selectAttack: (en, dx) => (Math.abs(dx) > 48 ? 'shoot' : 'chomp'),
    attacks: {
      shoot: {
        windupPose: 'windup', activePose: 'shoot',
        spawnProjectiles: (en, list) => list.push({ from: 'enemy', kind: 'can', x: en.x + en.face * 18, y: en.y - 16, vx: en.face * 1.8, vy: 0, dmg: 34, strength: 85, maxStrength: 85, radius: 9, pal: 'GOLD', t: 140 })
      },
      chomp: { windupPose: 'crouch', activePose: 'chomp', lungeVx: 3.4 }
    }
  });

  registerEnemy('EN_NEON_BRUISER', {
    name: 'NEON SIGN-SWINGER', shortName: 'NEON SWINGER', tier: 'T2 SPECIALIST', tierCode: 'T2', souls: 65,
    hp: 293, poise: 85, spd: 1.14, dmg: 24, radius: 13, atkRange: 64, reach: 58, scale: 1.0,
    weapon: true,
    note: 'Long-reach kanji neon-sign polearm (58px hitbox) with sweeping swing and sparking ground slam.',
    selectAttack: () => (Math.random() < 0.5 ? 'swing' : 'slam'),
    attacks: {
      swing: { windupPose: 'windup', activePose: 'swing' },
      slam: { windupPose: 'lift', activePose: 'slam', burst: { dx: 24, dy: -6, pal: 'CYAN', count: 6 } }
    }
  });

  registerEnemy('EN_DUMPSTER_HULK', {
    name: 'DUMPSTER-TOSS HULK', shortName: 'DUMP HULK', tier: 'T3 HEAVY', tierCode: 'T3', souls: 105,
    hp: 420, poise: 195, spd: 0.88, dmg: 30, radius: 16, atkRange: 110, reach: 56, scale: 1.05,
    isRanged: true, heavy: true,
    note: 'High-poise brute! Hurls jumpable rolling dumpsters from mid-range or charges with a shoulder ram up close.',
    selectAttack: (en, dx) => (Math.abs(dx) > 52 ? 'toss' : 'ram'),
    attacks: {
      toss: {
        windupPose: 'lift', activePose: 'toss',
        spawnProjectiles: (en, list) => list.push({ from: 'enemy', kind: 'dumpster', x: en.x + en.face * 22, y: en.y - 12, vx: en.face * 1.55, vy: 0, dmg: 48, strength: 115, maxStrength: 115, radius: 15, pal: 'GOLD', t: 170, jumpable: true })
      },
      ram: { windupPose: 'windup', activePose: 'ram', lungeVx: 4.3, burst: { dx: -12, dy: -4, pal: 'GOLD', count: 5 } }
    }
  });

  registerEnemy('EN_RAMEN_PYRO', {
    name: 'RAMEN-CART PYRO', shortName: 'RAMEN PYRO', tier: 'T2 SPECIALIST', tierCode: 'T2', souls: 65,
    hp: 285, poise: 80, spd: 0.96, dmg: 22, radius: 15, atkRange: 86, reach: 44, scale: 1.0,
    isRanged: true,
    ramenDropChance: 0.22,
    note: 'Wok-burner blasts rolling oil-flames down the lane + close-range sizzling ladle slam.',
    selectAttack: (en, dx) => (Math.abs(dx) > 42 ? 'flame' : 'ladle'),
    attacks: {
      flame: {
        windupPose: 'windup', activePose: 'flame', reach: 42,
        burst: { dx: 24, dy: -10, pal: 'GOLD', count: 6 },
        spawnProjectiles: (en, list) => {
          list.push({ from: 'enemy', kind: 'oil_flame', x: en.x + en.face * 26, y: en.y - 8, vx: en.face * 1.5, vy: 0, dmg: 38, strength: 95, maxStrength: 95, radius: 13, pal: 'PROPS16', t: 60, jumpable: true });
        }
      },
      ladle: {
        windupPose: 'ladle_up', activePose: 'ladle', reach: 44, lungeVx: 2.2,
        burst: { dx: 20, dy: -16, pal: 'GOLD', count: 7 }
      }
    }
  });

  registerEnemy('ENEMY_SHINOBI', {
    name: 'CRIMSON SHINOBI', shortName: 'SHINOBI', tier: 'T1 SKIRMISHER', tierCode: 'T1', souls: 40,
    hp: 218, poise: 55, spd: 1.58, dmg: 19, radius: 11, atkRange: 92, reach: 46, scale: 1.0,
    isRanged: true,
    note: 'Fast fragile skirmisher: flips & throws kunai from afar, or dives in with a fast lunging slash.',
    selectAttack: (en, dx) => (Math.abs(dx) > 46 ? 'throw' : 'slash'),
    attacks: {
      throw: {
        windupPose: 'flip', activePose: 'throw',
        spawnProjectiles: (en, list) => list.push({ from: 'enemy', kind: 'kunai', x: en.x + en.face * 14, y: en.y - 18, vx: en.face * 2.15, vy: 0, dmg: 32, strength: 75, maxStrength: 75, radius: 7, pal: 'GOLD', t: 120 })
      },
      slash: { windupPose: 'dive', activePose: 'slash', lungeVx: 3.1 }
    }
  });

  registerEnemy('ENEMY_BULWARK', {
    name: 'IRON BULWARK', shortName: 'BULWARK', tier: 'T3 HEAVY', tierCode: 'T3', souls: 100,
    hp: 375, poise: 185, spd: 0.86, dmg: 25, radius: 14, atkRange: 46, reach: 46, scale: 1.05,
    shield: true,
    note: 'Front riot-shield blocks 65% of low-poise frontal hits! Flank behind him (Step-Cut / Dusk Moon) or break with heavy skills.',
    selectAttack: () => 'slam',
    attacks: {
      slam: { windupPose: 'windup', activePose: 'slam', lungeVx: 2.3 }
    }
  });

  registerEnemy('ELITE_ONI', {
    name: 'ONI JUGGERNAUT', shortName: 'ONI ELITE', tier: 'T4 ELITE', tierCode: 'T4', souls: 320,
    hp: 980, poise: 400, spd: 1.04, dmg: 44, radius: 22, atkRange: 86, reach: 80, scale: 1.32,
    isElite: true,
    note: 'Towering 1.32x Elite! Massive poise bar — never flinches or launches until broken! Alternates armored bull-charge & tremor shockwave; enrages at 50% HP.',
    selectAttack: (en, dx) => (Math.abs(dx) > 48 ? 'charge' : 'slam'),
    attacks: {
      charge: { windupPose: 'crouch', activePose: 'charge', lungeVx: 4.7 },
      slam: {
        windupPose: 'windup', activePose: 'slam', shake: [12, 4],
        burst: { dx: 26, dy: -6, pal: 'GOLD', count: 10 },
        spawnProjectiles: (en, list) => list.push({ from: 'enemy', kind: 'shockwave', x: en.x + en.face * 26, y: en.y - 6, vx: en.face * 1.7, vy: 0, dmg: 58, strength: 190, maxStrength: 190, radius: 15, pal: 'GOLD', t: 120, jumpable: true })
      }
    }
  });

  registerEnemy('ELITE_IRON_GIRDER', {
    name: 'TETSUO — IRON GIRDER', shortName: 'IRON GIRDER', tier: 'T4 ELITE', tierCode: 'T4', souls: 300,
    hp: 920, poise: 380, spd: 1.00, dmg: 42, radius: 20, atkRange: 84, reach: 78, scale: 1.25,
    isElite: true, walkPoses: ['walk1', 'walk2'],
    note: 'Towering 1.25x Freight-Deck Elite! Huge steel I-Beam overhead slam unleashes a jumpable tremor shockwave, or lowers the girder for an armored battering-ram charge!',
    selectAttack: (en, dx) => (Math.abs(dx) > 54 ? 'charge' : 'slam'),
    attacks: {
      charge: { windupPose: 'windup', activePose: 'charge', lungeVx: 4.9, burst: { dx: -14, dy: -4, pal: 'GOLD', count: 6 } },
      slam: {
        windupPose: 'windup', activePose: 'slam', shake: [13, 4],
        burst: { dx: 28, dy: -6, pal: 'ORANGE', count: 10 },
        spawnProjectiles: (en, list) => list.push({ from: 'enemy', kind: 'shockwave', x: en.x + en.face * 28, y: en.y - 6, vx: en.face * 1.8, vy: 0, dmg: 58, strength: 190, maxStrength: 190, radius: 16, pal: 'PROPS16', t: 128, jumpable: true })
      }
    }
  });

  registerEnemy('BOSS_KUROGANE', {
    name: 'SHOGUN KUROGANE', shortName: 'BOSS KUROGANE', tier: 'T5 STAGE BOSS', tierCode: 'T5', souls: 850,
    hp: 1900, poise: 620, spd: 1.12, dmg: 48, radius: 24, atkRange: 100, reach: 96, scale: 1.60,
    isBoss: true,
    note: 'Towering 1.6x Armored Shogun Boss! Massive 96px odachi cleave, blazing lunge thrust, and Phase-2 crimson shockwave roar at 50% HP.',
    selectAttack: () => { const r = Math.random(); return r < 0.45 ? 'slash' : (r < 0.80 ? 'thrust' : 'roar'); },
    attacks: {
      slash: { windupPose: 'windup', activePose: 'slash', lungeVx: 3.1, shake: [9, 4] },
      thrust: { windupPose: 'windup', activePose: 'thrust', lungeVx: 5.1, shake: [8, 3] },
      roar: {
        windupPose: 'roar', activePose: 'roar', shake: [14, 5],
        spawnProjectiles: (en, list) => {
          list.push({ from: 'enemy', kind: 'shockwave', x: en.x + en.face * 28, y: en.y - 10, vx: en.face * 1.9, vy: 0, dmg: 62, strength: 300, maxStrength: 300, radius: 16, pal: 'CRIMSON', t: 145, jumpable: true });
          if (en.phase2) list.push({ from: 'enemy', kind: 'shockwave', x: en.x + en.face * 28, y: en.y - 26, vx: en.face * 2.15, vy: 0, dmg: 56, strength: 300, maxStrength: 300, radius: 14, pal: 'GOLD', t: 140 });
        }
      }
    }
  });

  registerEnemy('BOSS_KAZUCHI', {
    name: 'KAZUCHI, THUNDER-DRUMMER', shortName: 'BOSS KAZUCHI', tier: 'T5 STAGE BOSS', tierCode: 'T5', souls: 800,
    hp: 1800, poise: 600, spd: 1.16, dmg: 52, radius: 25, atkRange: 106, reach: 100, scale: 1.60,
    isBoss: true,
    note: 'Towering 1.6x Cyber-Raijin Boss! Hit cyan Thunder-Orbs to REFLECT them back for massive poise break! Jump over shockwave slams. Phase 2 unleashes 3-Orb volleys & Neon-Glaive!',
    selectAttack: (en) => { const r = Math.random(); return (en.phase2 && r < 0.45) ? 'glaive' : (r < 0.72 ? 'slam' : 'roar'); },
    attacks: {
      glaive: { windupPose: 'windup', activePose: 'glaive', lungeVx: 4.5, shake: [10, 4] },
      slam: {
        windupPose: 'windup', activePose: 'slam', shake: [14, 5],
        spawnProjectiles: (en, list) => {
          list.push({ from: 'enemy', kind: 'shockwave', x: en.x + en.face * 30, y: en.y - 6, vx: en.face * 1.95, vy: 0, dmg: 64, strength: 300, maxStrength: 300, radius: 16, pal: 'CYAN', t: 140, jumpable: true });
          if (en.phase2) list.push({ from: 'enemy', kind: 'shockwave', x: en.x - en.face * 22, y: en.y - 6, vx: -en.face * 1.65, vy: 0, dmg: 56, strength: 280, maxStrength: 280, radius: 14, pal: 'CYAN', t: 110, jumpable: true });
        }
      },
      roar: {
        windupPose: 'roar', activePose: 'roar', shake: [8, 3],
        spawnProjectiles: (en, list) => {
          list.push({ from: 'enemy', kind: 'thunder_orb', x: en.x + en.face * 24, y: en.y - 30, vx: en.face * 1.65, vy: -0.16, dmg: 56, strength: 270, maxStrength: 270, radius: 12, pal: 'CYAN', t: 190, reflectable: true });
          list.push({ from: 'enemy', kind: 'thunder_orb', x: en.x + en.face * 24, y: en.y - 16, vx: en.face * 1.65, vy: 0.16, dmg: 56, strength: 270, maxStrength: 270, radius: 12, pal: 'CYAN', t: 190, reflectable: true });
          if (en.phase2) list.push({ from: 'enemy', kind: 'thunder_orb', x: en.x + en.face * 26, y: en.y - 22, vx: en.face * 1.85, vy: 0, dmg: 62, strength: 290, maxStrength: 290, radius: 13, pal: 'CYAN', t: 190, reflectable: true });
        }
      }
    }
  });

  /* ==========================================================================
   * SHARED 16-COLOR PIXEL-ART PROJECTILE & PICKUP RENDERERS
   * ========================================================================== */
  function drawProjectile(ctx, p, env) {
    const px = Math.round(p.x - env.ox);
    const py = Math.round(p.y - env.oy);
    const tick = env.tick || 0;
    const flip = (p.vx || 0) < 0;
    const drawVfx = env.drawVfxSprite;
    if (!drawVfx) return false;
    const wScale = (p.maxStrength && p.strength < p.maxStrength)
      ? (0.72 + 0.28 * Math.max(0, p.strength / p.maxStrength))
      : 1.0;

    if (p.kind === 'dumpster') {
      const sprName = ((tick >> 2) & 1) ? 'en_dumpster_1' : 'en_dumpster_0';
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(px - 11, py + 8, 22, 4);
      drawVfx(sprName, px, py - 2, 'PROPS16', flip, wScale);
      return true;
    }
    if (p.kind === 'can') { drawVfx('en_soda_can', px, py, 'PROPS16', flip, wScale); return true; }
    if (p.kind === 'kunai') { drawVfx('en_kunai', px, py, 'PROPS16', flip, wScale); return true; }
    if (p.kind === 'thunder_orb') {
      const sc = (0.92 + 0.12 * Math.sin(tick * 0.45)) * wScale;
      drawVfx('en_thunder_orb', px, py, 'PROPS16', flip, sc);
      return true;
    }
    if (p.kind === 'shockwave') { drawVfx('en_tremor_wave', px, py - 4, 'PROPS16', flip, wScale); return true; }
    if (p.kind === 'oil_flame') { drawVfx('en_oil_flame', px, py - 4, 'PROPS16', ((tick >> 2) & 1) === 1, wScale); return true; }
    return false;
  }

  function drawPickup(ctx, pk, env) {
    const px = Math.round(pk.x - env.ox);
    const py = Math.round(pk.y - env.oy);
    const bob = Math.round(Math.sin((env.tick || 0) * 0.15) * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.fillRect(px - 8, py + 2, 16, 4);
    if (env.drawVfxSprite) env.drawVfxSprite('en_ramen_bowl', px, py - 7 + bob, 'PROPS16', false, 1.0);
  }

  /* ==========================================================================
   * PUBLIC MODULE API (BACKWARD-COMPATIBLE FACADE OVER EnemyBase)
   * ========================================================================== */
  const api = {
    EnemyBase,
    SPECS,
    STAGE_HANDICAPS,
    getStageConfig,
    get ORDER() { return Object.keys(SPECS); },
    registerEnemy,
    createEnemy: (kind, x, y, opts) => new EnemyBase(kind, x, y, opts),
    getAttackReach: (en) => (en && typeof en.getAttackReach === 'function' ? en.getAttackReach() : 44),
    canDisplace: (en) => !!(en && typeof en.canDisplace === 'function' && en.canDisplace()),
    chooseAttack: (en, dx) => { if (en && typeof en.chooseAttack === 'function') en.chooseAttack(dx); },
    applyHit: (en, dmg, poiseDmg, kbX, launchVz, env) => { if (en && typeof en.takeHit === 'function') en.takeHit(dmg, poiseDmg, kbX, launchVz, env); },
    resolveSeparation,
    updateAll: (enemies, player, env) => {
      // Stage/Wave Attacker Token Cap: limits simultaneous melee & ranged attackers so combat stays fair & readable
      const sc = getStageConfig(env.stage || 1);
      const atkTokens = {
        meleeUsed: 0,
        rangedUsed: 0,
        meleeMax: env.maxMeleeAtk != null ? env.maxMeleeAtk : sc.maxMeleeAtk,
        rangedMax: env.maxRangedAtk != null ? env.maxRangedAtk : sc.maxRangedAtk
      };
      // Assign alternating pincer/flank sides to active melee enemies & tally currently attacking enemies
      let flankIdx = 0;
      for (const en of enemies) {
        if (!en.dead && !en.isBoss && (en.state === 'atk_windup' || en.state === 'atk_active')) {
          if (en.spec && en.spec.isRanged) atkTokens.rangedUsed++;
          else atkTokens.meleeUsed++;
        }
        if (!en.dead && !en.isRanged && !en.isBoss && en.state !== 'disguise' && en.state !== 'fall') {
          en.flankSide = (flankIdx % 2 === 0) ? 1 : -1;
          en.flankYOff = ((flankIdx % 3) - 1) * 7;
          flankIdx++;
        } else {
          en.flankSide = 0;
          en.flankYOff = 0;
        }
      }
      const stepEnv = Object.assign({}, env, { atkTokens });
      for (const en of enemies) en.update(player, stepEnv);
      // Crowd Bowling: knocked-back/flying enemy slams into other enemies behind them!
      for (let i = 0; i < enemies.length; i++) {
        const a = enemies[i];
        if (a.dead || a.state !== 'hurt' || a.bowlCd > 0 || Math.abs(a.vx) < 2.2) continue;
        for (let j = 0; j < enemies.length; j++) {
          if (i === j) continue;
          const b = enemies[j];
          if (b.dead || b.state === 'disguise') continue;
          if (Math.hypot(a.x - b.x, (a.y - b.y) * 1.5) < (a.radius + b.radius) * 0.95) {
            a.bowlCd = 14;
            if (env.onCrowdBowl) {
              env.onCrowdBowl(a, b);
            } else {
              b.takeHit(12, 32, Math.sign(a.vx) * 2.6, 2.2, {
                player,
                vfxPal: 'GOLD',
                aiMode: env.aiMode,
                pickups: env.pickups,
                hitX: (a.x + b.x) * 0.5,
                hitY: b.y - 20 - b.z,
                heavy: true,
                spawnFloat: env.spawnFloat,
                spawnBurst: env.spawnBurst,
                spawnImpact: env.spawnImpact,
                playSfx: env.playSfx,
                setHitstop: env.setHitstop || (() => {}),
                setShake: env.setShake || (() => {}),
                onEnemyDefeated: env.onEnemyDefeated,
                onBossPhase2: env.onBossPhase2
              });
              env.spawnFloat(b.x, b.y - 46 - b.z, 'BOWLED!', '#ffea70');
            }
            break;
          }
        }
      }
    },
    drawEnemy: (ctx, en, env) => { if (en && typeof en.draw === 'function') en.draw(ctx, env); },
    drawBossHud,
    drawProjectile,
    drawPickup
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.SoulfistEnemyEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
