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

  function registerEnemy(kind, spec) {
    SPECS[kind] = Object.assign({
      name: kind,
      shortName: kind,
      tier: 'MOB',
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
      dropsRamen: false,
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

      this.hp = def.hp; this.maxHp = def.hp;
      this.poise = def.poise; this.maxPoise = def.poise;
      this.poiseBroken = false;
      this.poiseDelay = 0;

      this.spd = def.spd; this.dmg = def.dmg;
      this.radius = def.radius; this.atkRange = def.atkRange;
      this.scale = def.scale || 1.0;

      this.state = (def.disguise && allowDisguise) ? 'disguise' : 'idle';
      this.pose = 'idle';
      this.stateT = 0;
      this.cd = o.cd !== undefined ? o.cd : 28;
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
      this.dead = false; this.deadT = 0;

      this.isElite = !!def.isElite;
      this.isBoss = !!def.isBoss;
      this.dropsRamen = !!def.dropsRamen;
      this.shield = !!def.shield;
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
      this.stateT = atk.windupT || (this.isBoss ? 24 : 20);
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
      if (this.dead) return;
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
      this.hp = Math.max(0, this.hp - dmg);
      this.poise = Math.max(0, this.poise - poiseDmg);

      player.chi = Math.min(player.maxChi, player.chi + 5);
      if (!player.ultMode) player.ult = Math.min(player.maxUlt, player.ult + 6);
      player.comboCount++;
      player.comboTimer = 95;
      env.spawnBurst(hitX, hitY, vfxPal, (this.poise <= 0 || this.hp <= 0) ? (heavy ? 8 : 5) : 3);
      env.spawnFloat(this.x, this.y - 38 - this.z, String(dmg), (this.poise <= 0 || this.hp <= 0) ? '#ffea70' : '#fff');

      // Arcade beat-'em-up 0-HP deferred KO (corpse-juggle / Super completion):
      // At 0 HP, enemy stays targetable & juggleable until the combo/juggle/Super ends
      // and they settle on the floor — zero per-move non-lethal hacks needed!
      if (this.hp <= 0) {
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
      // Enemy stays vulnerable through a recovery delay gap AND until poise refills to 100%!
      this.poise = 0;
      this.poiseBroken = true;
      this.bounced = false;
      this.wallBounced = false;
      this.poiseDelay = !wasBroken ? (this.isBoss ? 75 : 95) : Math.max(this.poiseDelay, this.isBoss ? 36 : 48);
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

    /** Finalize KO once a 0-HP enemy finishes being combo'd / juggled / Super'd and settles. */
    finishKO(env) {
      if (this.dead) return;
      this.hp = 0;
      this.koPending = false;
      this.dead = true;
      this.deadT = 36;
      this.state = 'down';
      this.pose = 'down';
      this.poise = 0;
      this.poiseBroken = true;
      if (env.playSfx) env.playSfx('ko');
      if (this.dropsRamen && env.pickups) {
        env.pickups.push({ kind: 'ramen', x: this.x, y: this.y, t: 600 });
        env.spawnFloat(this.x, this.y - 48, 'HEAL RAMEN!', '#88ff98');
      }
      if (env.onEnemyDefeated) env.onEnemyDefeated(this);
    }

    /** Gradually recover broken poise after the vulnerability gap; stays vulnerable until 100%. */
    _tickPoiseRecovery(env) {
      if (!this.poiseBroken || this.dead || this.hp <= 0) return;
      if (this.state === 'hurt' || this.z > 0) return;
      if (this.poiseDelay > 0) {
        this.poiseDelay--;
        return;
      }
      const rate = this.maxPoise / (this.isBoss ? 95 : 115);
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

      // 0-HP deferred KO state: stays targetable & juggleable while combo/juggle/Super continues,
      // then finalizes KO (or refills in DUMMY mode) once grounded & out of hitstun/Super.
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
        env.clampEnemy(this);
        if (this.stateT <= 0 && this.z <= 0 && this.vz <= 0 && !player.ultMode) {
          if (aiMode === 'dummy') {
            this.hp = this.maxHp;
            this.poise = this.maxPoise;
            this.poiseBroken = false;
            this.koPending = false;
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
        if (dist < 90) {
          this.state = 'idle';
          env.spawnFloat(this.x, this.y - 44, 'MIMIC AMBUSH!', '#ffea70');
          env.spawnBurst(this.x, this.y - 18, 'CYAN', 6);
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
        return;
      }

      if (this.state === 'atk_windup') {
        this.stateT--;
        if (this.stateT <= 0) {
          const atk = this.curAttack || {};
          this.state = 'atk_active';
          this.hitPlayer = false;
          this.stateT = atk.activeT || (this.isBoss ? 24 : (this.isElite ? 22 : 20));
          this.pose = atk.activePose || 'slam';
          if (atk.lungeVx) this.vx = this.face * atk.lungeVx;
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
          env.applyHitToPlayer(this.dmg, this.face * (this.isBoss ? 3.8 : 2.8));
        }
        if (this.stateT <= 0) {
          const atk = this.curAttack || {};
          this.state = 'atk_recover';
          this.stateT = atk.recoverT || (this.isBoss ? 18 : (this.isElite ? 16 : 14));
        }
        env.clampEnemy(this);
        return;
      }

      if (this.state === 'atk_recover') {
        this.x += this.vx; this.vx *= 0.80;
        this.stateT--;
        if (this.stateT <= 0) {
          this.state = 'idle';
          this.curAttack = null;
          this.cd = aiMode === 'atk_loop' ? 20 : (this.isBoss ? (this.phase2 ? 24 : 32) : 44);
        }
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
        if (Math.abs(dx) > desiredDist || Math.abs(dy) > 14) {
          const wp = this.spec.walkPoses || ['idle', 'walk'];
          this.pose = wp[(tick >> 3) % wp.length];
          this.x += Math.sign(dx) * this.spd;
          this.y += Math.sign(dy) * (this.spd * 0.65);
        } else {
          this.pose = 'idle';
          if (this.cd <= 0) this.chooseAttack(dx);
        }
      }
      env.clampEnemy(this);
    }

    draw(ctx, env) {
      const spr = env.enemySprites[this.kind];
      if (!spr) return;
      const pData = spr.poses[this.pose] || spr.poses.idle;
      const ex = Math.round(this.x - env.ox);
      const ey = Math.round(this.y - env.oy);
      const s = this.scale || 1.0;
      const tick = env.tick || 0;

      // Boss/Elite flashing danger telegraph during windup
      if ((this.isBoss || this.isElite) && this.state === 'atk_windup') {
        const r = this.getAttackReach();
        ctx.fillStyle = ((tick >> 2) & 1) ? 'rgba(255,55,70,0.34)' : 'rgba(255,210,60,0.22)';
        ctx.fillRect(this.face > 0 ? ex : ex - r, ey - 10, r, 16);
      }

      // Ground shadow
      ctx.fillStyle = this.isBoss ? 'rgba(0,0,0,0.62)' : 'rgba(0,0,0,0.45)';
      const shW = Math.round(this.radius * 1.9);
      ctx.fillRect(ex - Math.floor(shW / 2), ey - 2, shW, this.isBoss ? 6 : 4);

      const pal = this.flash > 0 ? env.flashPal : spr.palette16;
      const flip = this.face < 0;
      const sc = env.getSpriteCanvas(pData.rows, pal, flip, 'E_' + this.kind + '_' + this.pose + (this.flash > 0 ? 'W' : ''));
      const dw = Math.round(sc.width * s);
      const dh = Math.round(sc.height * s);
      const rawAx = flip ? (sc.width - (pData.anchor_x || Math.floor(sc.width / 2))) : (pData.anchor_x || Math.floor(sc.width / 2));
      const ax = Math.round(rawAx * s);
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
      if (!en.dead && (en.z || 0) < 12 && en.state !== 'disguise') {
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
    name: 'VENDING-MACHINE MIMIC', shortName: 'VEND MIMIC', tier: 'WILD AREA-1 MOB',
    hp: 130, poise: 50, spd: 0.95, dmg: 14, radius: 13, atkRange: 95, reach: 44, scale: 1.0,
    isRanged: true, disguise: true,
    note: 'Ambush disguise -> wakes when you approach! Fires explosive soda cans at range and lunging chomp up close.',
    selectAttack: (en, dx) => (Math.abs(dx) > 48 ? 'shoot' : 'chomp'),
    attacks: {
      shoot: {
        windupPose: 'windup', activePose: 'shoot',
        spawnProjectiles: (en, list) => list.push({ from: 'enemy', kind: 'can', x: en.x + en.face * 18, y: en.y - 16, vx: en.face * 3.1, vy: 0, dmg: 14, radius: 9, pal: 'GOLD', t: 75 })
      },
      chomp: { windupPose: 'crouch', activePose: 'chomp', lungeVx: 3.2 }
    }
  });

  registerEnemy('EN_NEON_BRUISER', {
    name: 'NEON SIGN-SWINGER', shortName: 'NEON SWINGER', tier: 'WILD AREA-1 MOB',
    hp: 145, poise: 56, spd: 1.05, dmg: 17, radius: 13, atkRange: 62, reach: 56, scale: 1.0,
    weapon: true,
    note: 'Long-reach kanji neon-sign polearm (56px hitbox) with sweeping swing and sparking ground slam.',
    selectAttack: () => (Math.random() < 0.5 ? 'swing' : 'slam'),
    attacks: {
      swing: { windupPose: 'windup', activePose: 'swing' },
      slam: { windupPose: 'lift', activePose: 'slam', burst: { dx: 24, dy: -6, pal: 'CYAN', count: 6 } }
    }
  });

  registerEnemy('EN_DUMPSTER_HULK', {
    name: 'DUMPSTER-TOSS HULK', shortName: 'DUMP HULK', tier: 'WILD AREA-1 MOB',
    hp: 210, poise: 165, spd: 0.80, dmg: 22, radius: 16, atkRange: 108, reach: 54, scale: 1.05,
    isRanged: true, heavy: true,
    note: 'High-poise brute! Hurls jumpable rolling dumpsters from mid-range or charges with a shoulder ram up close.',
    selectAttack: (en, dx) => (Math.abs(dx) > 52 ? 'toss' : 'ram'),
    attacks: {
      toss: {
        windupPose: 'lift', activePose: 'toss',
        spawnProjectiles: (en, list) => list.push({ from: 'enemy', kind: 'dumpster', x: en.x + en.face * 22, y: en.y - 12, vx: en.face * 2.7, vy: 0, dmg: 22, radius: 15, pal: 'GOLD', t: 90, jumpable: true })
      },
      ram: { windupPose: 'windup', activePose: 'ram', lungeVx: 4.0, burst: { dx: -12, dy: -4, pal: 'GOLD', count: 5 } }
    }
  });

  registerEnemy('EN_RAMEN_PYRO', {
    name: 'RAMEN-CART PYRO', shortName: 'RAMEN PYRO', tier: 'WILD AREA-1 MOB',
    hp: 150, poise: 60, spd: 0.88, dmg: 16, radius: 15, atkRange: 76, reach: 64, scale: 1.0,
    dropsRamen: true,
    note: 'Wok-burner flamethrower cone (64px) + ladle bash. Defeating him drops a +40 HP Healing Ramen Bowl!',
    selectAttack: (en, dx) => (Math.abs(dx) > 36 ? 'flame' : 'ladle'),
    attacks: {
      flame: { windupPose: 'windup', activePose: 'flame' },
      ladle: { windupPose: 'ladle_up', activePose: 'ladle' }
    }
  });

  registerEnemy('ENEMY_SHINOBI', {
    name: 'CRIMSON SHINOBI', shortName: 'SHINOBI', tier: 'CORE MOB',
    hp: 115, poise: 36, spd: 1.48, dmg: 13, radius: 11, atkRange: 88, reach: 44, scale: 1.0,
    isRanged: true,
    note: 'Fast fragile skirmisher: flips & throws kunai from afar, or dives in with a fast lunging slash.',
    selectAttack: (en, dx) => (Math.abs(dx) > 46 ? 'throw' : 'slash'),
    attacks: {
      throw: {
        windupPose: 'flip', activePose: 'throw',
        spawnProjectiles: (en, list) => list.push({ from: 'enemy', kind: 'kunai', x: en.x + en.face * 14, y: en.y - 18, vx: en.face * 3.8, vy: 0, dmg: 12, radius: 7, pal: 'GOLD', t: 65 })
      },
      slash: { windupPose: 'dive', activePose: 'slash', lungeVx: 2.8 }
    }
  });

  registerEnemy('ENEMY_BULWARK', {
    name: 'IRON BULWARK', shortName: 'BULWARK', tier: 'CORE MOB',
    hp: 190, poise: 150, spd: 0.78, dmg: 18, radius: 14, atkRange: 44, reach: 44, scale: 1.05,
    shield: true,
    note: 'Front riot-shield blocks 65% of low-poise frontal hits! Flank behind him (Step-Cut / Dusk Moon) or break with heavy skills.',
    selectAttack: () => 'slam',
    attacks: {
      slam: { windupPose: 'windup', activePose: 'slam', lungeVx: 2.0 }
    }
  });

  registerEnemy('ELITE_ONI', {
    name: 'ONI JUGGERNAUT', shortName: 'ONI ELITE', tier: 'ELITE',
    hp: 600, poise: 450, spd: 0.96, dmg: 32, radius: 22, atkRange: 84, reach: 78, scale: 1.32,
    isElite: true,
    note: 'Towering 1.32x Elite! Massive poise bar — never flinches or launches until broken! Alternates armored bull-charge & tremor shockwave; enrages at 50% HP.',
    selectAttack: (en, dx) => (Math.abs(dx) > 48 ? 'charge' : 'slam'),
    attacks: {
      charge: { windupPose: 'crouch', activePose: 'charge', lungeVx: 4.4 },
      slam: {
        windupPose: 'windup', activePose: 'slam', shake: [12, 4],
        burst: { dx: 26, dy: -6, pal: 'GOLD', count: 10 },
        spawnProjectiles: (en, list) => list.push({ from: 'enemy', kind: 'shockwave', x: en.x + en.face * 26, y: en.y - 6, vx: en.face * 2.9, vy: 0, dmg: 26, radius: 15, pal: 'GOLD', t: 65, jumpable: true })
      }
    }
  });

  registerEnemy('ELITE_IRON_GIRDER', {
    name: 'TETSUO — IRON GIRDER', shortName: 'IRON GIRDER', tier: 'AREA-1 ELITE',
    hp: 580, poise: 400, spd: 0.92, dmg: 30, radius: 20, atkRange: 82, reach: 76, scale: 1.25,
    isElite: true, walkPoses: ['walk1', 'walk2'],
    note: 'Towering 1.25x Freight-Deck Elite! Huge steel I-Beam overhead slam unleashes a jumpable tremor shockwave, or lowers the girder for an armored battering-ram charge!',
    selectAttack: (en, dx) => (Math.abs(dx) > 54 ? 'charge' : 'slam'),
    attacks: {
      charge: { windupPose: 'windup', activePose: 'charge', lungeVx: 4.6, burst: { dx: -14, dy: -4, pal: 'GOLD', count: 6 } },
      slam: {
        windupPose: 'windup', activePose: 'slam', shake: [13, 4],
        burst: { dx: 28, dy: -6, pal: 'ORANGE', count: 10 },
        spawnProjectiles: (en, list) => list.push({ from: 'enemy', kind: 'shockwave', x: en.x + en.face * 28, y: en.y - 6, vx: en.face * 3.1, vy: 0, dmg: 28, radius: 16, pal: 'PROPS16', t: 70, jumpable: true })
      }
    }
  });

  registerEnemy('BOSS_KUROGANE', {
    name: 'SHOGUN KUROGANE', shortName: 'BOSS KUROGANE', tier: 'BOSS (LEGACY)',
    hp: 1100, poise: 660, spd: 1.04, dmg: 36, radius: 24, atkRange: 98, reach: 94, scale: 1.60,
    isBoss: true,
    note: 'Towering 1.6x Armored Shogun Boss! Massive 94px odachi cleave, blazing lunge thrust, and Phase-2 crimson shockwave roar at 50% HP.',
    selectAttack: () => { const r = Math.random(); return r < 0.45 ? 'slash' : (r < 0.80 ? 'thrust' : 'roar'); },
    attacks: {
      slash: { windupPose: 'windup', activePose: 'slash', lungeVx: 2.8, shake: [9, 4] },
      thrust: { windupPose: 'windup', activePose: 'thrust', lungeVx: 4.8, shake: [8, 3] },
      roar: {
        windupPose: 'roar', activePose: 'roar', shake: [14, 5],
        spawnProjectiles: (en, list) => {
          list.push({ from: 'enemy', kind: 'shockwave', x: en.x + en.face * 28, y: en.y - 10, vx: en.face * 3.3, vy: 0, dmg: 30, radius: 16, pal: 'CRIMSON', t: 80, jumpable: true });
          if (en.phase2) list.push({ from: 'enemy', kind: 'shockwave', x: en.x + en.face * 28, y: en.y - 26, vx: en.face * 3.8, vy: 0, dmg: 26, radius: 14, pal: 'GOLD', t: 75 });
        }
      }
    }
  });

  registerEnemy('BOSS_KAZUCHI', {
    name: 'KAZUCHI, THUNDER-DRUMMER', shortName: 'BOSS KAZUCHI', tier: 'AREA-1 BOSS',
    hp: 1200, poise: 720, spd: 1.08, dmg: 38, radius: 25, atkRange: 104, reach: 98, scale: 1.60,
    isBoss: true,
    note: 'Towering 1.6x Cyber-Raijin Boss! Hit cyan Thunder-Orbs to REFLECT them back for massive poise break! Jump over shockwave slams. Phase 2 unleashes 3-Orb volleys & Neon-Glaive!',
    selectAttack: (en) => { const r = Math.random(); return (en.phase2 && r < 0.45) ? 'glaive' : (r < 0.72 ? 'slam' : 'roar'); },
    attacks: {
      glaive: { windupPose: 'windup', activePose: 'glaive', lungeVx: 4.2, shake: [10, 4] },
      slam: {
        windupPose: 'windup', activePose: 'slam', shake: [14, 5],
        spawnProjectiles: (en, list) => {
          list.push({ from: 'enemy', kind: 'shockwave', x: en.x + en.face * 30, y: en.y - 6, vx: en.face * 3.4, vy: 0, dmg: 30, radius: 16, pal: 'CYAN', t: 75, jumpable: true });
          if (en.phase2) list.push({ from: 'enemy', kind: 'shockwave', x: en.x - en.face * 22, y: en.y - 6, vx: -en.face * 2.8, vy: 0, dmg: 24, radius: 14, pal: 'CYAN', t: 60, jumpable: true });
        }
      },
      roar: {
        windupPose: 'roar', activePose: 'roar', shake: [8, 3],
        spawnProjectiles: (en, list) => {
          list.push({ from: 'enemy', kind: 'thunder_orb', x: en.x + en.face * 24, y: en.y - 30, vx: en.face * 2.8, vy: -0.28, dmg: 26, radius: 12, pal: 'CYAN', t: 105, reflectable: true });
          list.push({ from: 'enemy', kind: 'thunder_orb', x: en.x + en.face * 24, y: en.y - 16, vx: en.face * 2.8, vy: 0.28, dmg: 26, radius: 12, pal: 'CYAN', t: 105, reflectable: true });
          if (en.phase2) list.push({ from: 'enemy', kind: 'thunder_orb', x: en.x + en.face * 26, y: en.y - 22, vx: en.face * 3.2, vy: 0, dmg: 28, radius: 13, pal: 'CYAN', t: 105, reflectable: true });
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

    if (p.kind === 'dumpster') {
      const sprName = ((tick >> 2) & 1) ? 'en_dumpster_1' : 'en_dumpster_0';
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(px - 11, py + 8, 22, 4);
      drawVfx(sprName, px, py - 2, 'PROPS16', flip, 1.0);
      return true;
    }
    if (p.kind === 'can') { drawVfx('en_soda_can', px, py, 'PROPS16', flip, 1.0); return true; }
    if (p.kind === 'kunai') { drawVfx('en_kunai', px, py, 'PROPS16', flip, 1.0); return true; }
    if (p.kind === 'thunder_orb') {
      const sc = 0.92 + 0.12 * Math.sin(tick * 0.45);
      drawVfx('en_thunder_orb', px, py, 'PROPS16', flip, sc);
      return true;
    }
    if (p.kind === 'shockwave') { drawVfx('en_tremor_wave', px, py - 4, 'PROPS16', flip, 1.0); return true; }
    if (p.kind === 'oil_flame') { drawVfx('en_oil_flame', px, py - 4, 'PROPS16', ((tick >> 2) & 1) === 1, 1.0); return true; }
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
    get ORDER() { return Object.keys(SPECS); },
    registerEnemy,
    createEnemy: (kind, x, y, opts) => new EnemyBase(kind, x, y, opts),
    getAttackReach: (en) => (en && typeof en.getAttackReach === 'function' ? en.getAttackReach() : 44),
    canDisplace: (en) => !!(en && typeof en.canDisplace === 'function' && en.canDisplace()),
    chooseAttack: (en, dx) => { if (en && typeof en.chooseAttack === 'function') en.chooseAttack(dx); },
    applyHit: (en, dmg, poiseDmg, kbX, launchVz, env) => { if (en && typeof en.takeHit === 'function') en.takeHit(dmg, poiseDmg, kbX, launchVz, env); },
    resolveSeparation,
    updateAll: (enemies, player, env) => {
      for (const en of enemies) en.update(player, env);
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
