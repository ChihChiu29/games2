import { TypingStream } from "./typing.js";
import { createStarterWeapons, buildLevelUpChoices, MAX_OWNED_WEAPONS } from "./weapons.js";

export const ARENA_W = 860;
export const ARENA_H = 580;

function distPointToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  if (len2 <= 1e-6) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * dx + (py - y1) * dy) / len2;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

export const ENEMY_TYPES = {
  imp: {
    id: "imp", name: "Imp", sprite: "imp", size: 36,
    hp: 34, shield: 0, armor: 0, speed: 46, dmg: 10, xp: 8,
  },
  pinky: {
    id: "pinky", name: "Pinky", sprite: "pinky", size: 40,
    hp: 46, shield: 0, armor: 0, speed: 66, dmg: 14, xp: 11,
  },
  shield_trooper: {
    id: "shield_trooper", name: "Shield Trooper", sprite: "shield_trooper", size: 40,
    hp: 38, shield: 55, armor: 0, speed: 44, dmg: 12, xp: 16,
  },
  cacodemon: {
    id: "cacodemon", name: "Cacodemon", sprite: "cacodemon", size: 44,
    hp: 78, shield: 0, armor: 0.15, speed: 40, dmg: 16, xp: 18,
  },
  revenant: {
    id: "revenant", name: "Revenant", sprite: "revenant", size: 44,
    hp: 86, shield: 0, armor: 0.30, speed: 58, dmg: 18, xp: 22,
  },
  mancubus: {
    id: "mancubus", name: "Mancubus", sprite: "mancubus", size: 52,
    hp: 155, shield: 0, armor: 0.42, speed: 30, dmg: 24, xp: 30,
  },
  shambler: {
    id: "shambler", name: "Quake Shambler", sprite: "shambler", size: 58,
    hp: 210, shield: 120, armor: 0.25, speed: 36, dmg: 28, xp: 50, boss: true,
  },
  cyberdemon: {
    id: "cyberdemon", name: "Cyberdemon", sprite: "cyberdemon", size: 68,
    hp: 380, shield: 80, armor: 0.40, speed: 28, dmg: 36, xp: 85, boss: true,
  },
};

export class DoomTypeGame {
  constructor(audio = null) {
    this.audio = audio;
    this.state = "TITLE"; // TITLE | PLAYING | LEVELUP | GAMEOVER
    this.typing = new TypingStream();
    this.resetRun(true);
  }

  resetRun(stayTitle = false) {
    this.state = stayTitle ? "TITLE" : "PLAYING";
    this.elapsed = 0;
    this.wave = 1;
    this.kills = 0;
    this.shotsFired = 0;
    this.reloadsCompleted = 0;
    this.wordsMatched = 0;
    this.charsTyped = 0;
    this.keystrokeTimes = [];
    this.streak = 0;
    this.bestStreak = 0;
    this.shake = 0;
    this.hurtFlash = 0;
    this.shieldFlash = 0;
    this.volleyFlash = 0;

    this.player = {
      x: ARENA_W / 2,
      y: ARENA_H / 2,
      hp: 100,
      maxHp: 100,
      shield: 50,
      maxShield: 50,
      shieldRegen: 7.0,
      shieldDelay: 3.2,
      shieldCooldown: 0,
      invuln: 0,
      level: 1,
      xp: 0,
      xpNext: 32,
      pendingLevelUps: 0,
      dmgMult: 1.0,
      fireRateMult: 1.0,
      critChance: 0.10,
      bonusPellets: 0,
      muzzleFlash: 0,
      recoil: 0,
      aimAngle: 0,
    };

    this.weapons = createStarterWeapons();
    this.typing.clear();

    this.enemies = [];
    this.projectiles = [];
    this.medkits = [];
    this.particles = [];
    this.rings = [];
    this.floats = [];
    this.beams = [];
    this.decals = [];
    this.primaryTarget = null;

    this.spawnTimer = 0.6;
    this.draftChoices = [];
    this.bannerText = "";
    this.bannerTimer = 0;
    this.bossSpawnedWave = 0;
    this.gameOverLock = 0;

    // Seed 2 early Imps on the perimeter so action begins right away
    this.spawnEnemy("imp");
    this.spawnEnemy("imp");
  }

  startRun() {
    this.resetRun(false);
    if (this.audio) this.audio.startMusic();
  }

  openLevelUp() {
    if (this.state !== "PLAYING" || this.player.pendingLevelUps <= 0) return;
    if (this.draftChoices.length === 0) {
      this.draftChoices = buildLevelUpChoices(this.weapons, this.wave);
    }
    this.state = "LEVELUP";
    if (this.audio) this.audio.playSfx("levelup");
  }

  pickLevelUp(idx) {
    if (this.state !== "LEVELUP") return;
    if (idx < 0 || idx >= this.draftChoices.length) return;
    const ch = this.draftChoices[idx];
    if (ch.type === "gun") {
      if (this.weapons.length < MAX_OWNED_WEAPONS) {
        this.weapons.push(ch.gun);
      }
    } else if (ch.type === "stat") {
      ch.upgrade.apply(this.player, this.weapons);
    }
    this.player.pendingLevelUps = Math.max(0, this.player.pendingLevelUps - 1);
    if (this.player.pendingLevelUps > 0) {
      this.draftChoices = buildLevelUpChoices(this.weapons, this.wave);
    } else {
      this.draftChoices = [];
      this.state = "PLAYING";
    }
    if (this.audio) this.audio.playSfx("pick");
  }

  handleKey(key, code) {
    if (this.state === "TITLE") {
      if (key === "Enter" || key === " ") {
        this.startRun();
      }
      return;
    }

    if (this.state === "GAMEOVER") {
      if (this.gameOverLock > 0) return;
      if (key === "Enter" || key === " " || key === "r" || key === "R") {
        this.startRun();
      }
      return;
    }

    if (this.state === "LEVELUP") {
      if (key === "1") this.pickLevelUp(0);
      else if (key === "2") this.pickLevelUp(1);
      else if (key === "3") this.pickLevelUp(2);
      else if (key === "Escape") this.state = "PLAYING";
      return;
    }

    // === STATE: PLAYING ===
    if (key === "Tab") {
      if (this.player.pendingLevelUps > 0) {
        this.openLevelUp();
      }
      return;
    }
    if (key === "Backspace") {
      this.typing.backspace();
      return;
    }
    if (key === "Escape") {
      this.typing.clear();
      return;
    }
    if (key === "Enter") {
      // Optional immediate force-check if player hits Enter out of habit!
      if (this.typing.text.trim().length > 0) {
        this.typing.dirty = true;
        this.typing.idleMs = 9999;
      }
      return;
    }
    if (key === " ") {
      return;
    }
    if (key.length === 1) {
      const low = key.toLowerCase();
      if (low >= "a" && low <= "z") {
        this.typing.appendChar(low);
        this.charsTyped++;
        this.keystrokeTimes.push(this.elapsed);
        if (this.audio) this.audio.playSfx("key");
      }
    }
  }

  spawnEnemy(forceType = null) {
    let typeKey = forceType;
    if (!typeKey) {
      const r = Math.random();
      if (this.wave === 1) {
        typeKey = r < 0.70 ? "imp" : "pinky";
      } else if (this.wave === 2) {
        if (r < 0.30) typeKey = "imp";
        else if (r < 0.55) typeKey = "pinky";
        else if (r < 0.80) typeKey = "shield_trooper";
        else typeKey = "cacodemon";
      } else if (this.wave === 3) {
        if (r < 0.22) typeKey = "shield_trooper";
        else if (r < 0.45) typeKey = "cacodemon";
        else if (r < 0.72) typeKey = "revenant";
        else typeKey = "mancubus";
      } else {
        if (r < 0.18) typeKey = "shield_trooper";
        else if (r < 0.36) typeKey = "cacodemon";
        else if (r < 0.60) typeKey = "revenant";
        else if (r < 0.84) typeKey = "mancubus";
        else typeKey = "shambler";
      }
    }

    const def = ENEMY_TYPES[typeKey];
    const hpScale = 1 + (this.wave - 1) * 0.14;
    const edge = Math.floor(Math.random() * 4);
    let x = 0, y = 0;
    const pad = 28;
    if (edge === 0) { x = pad + Math.random() * (ARENA_W - pad * 2); y = pad; }
    else if (edge === 1) { x = pad + Math.random() * (ARENA_W - pad * 2); y = ARENA_H - pad; }
    else if (edge === 2) { x = pad; y = pad + Math.random() * (ARENA_H - pad * 2); }
    else { x = ARENA_W - pad; y = pad + Math.random() * (ARENA_H - pad * 2); }

    this.enemies.push({
      id: Math.random(),
      def,
      x,
      y,
      hp: Math.round(def.hp * hpScale),
      maxHp: Math.round(def.hp * hpScale),
      shield: Math.round(def.shield * hpScale),
      maxShield: Math.round(def.shield * hpScale),
      burnTimer: 0,
      burnDps: 0,
      hitFlash: 0,
      bobPhase: Math.random() * Math.PI * 2,
    });
  }

  findBestTarget(gun) {
    if (this.enemies.length === 0) return null;
    // Smart targeting: shield-breaker guns prioritize shielded enemies if close-ish!
    let best = null;
    let bestScore = Infinity;
    for (const e of this.enemies) {
      const d = Math.hypot(e.x - this.player.x, e.y - this.player.y);
      let score = d;
      if (gun.shieldMult >= 2.0 && e.shield > 0) score *= 0.62;
      if (gun.armorPierce && e.def.armor >= 0.25) score *= 0.72;
      if (score < bestScore) {
        bestScore = score;
        best = e;
      }
    }
    return best;
  }

  reloadWeapon(gun, stackIdx = 0) {
    this.reloadsCompleted++;
    gun.ammo = gun.maxAmmo;
    gun.fireTimer = Math.min(gun.fireTimer, 0.08);
    gun.reloadFlash = 0.45;
    this.volleyFlash = 0.28;
    if (this.audio && stackIdx === 0) this.audio.playSfx("reload");
    this.spawnFloat(
      this.player.x,
      this.player.y - 30 - stackIdx * 18,
      `RELOAD ${gun.name.split(" ")[0].toUpperCase()}!`,
      "#38bdf8",
      false
    );
  }

  fireWeapon(gun) {
    this.shotsFired++;
    const target = this.findBestTarget(gun);
    let baseAngle = this.player.aimAngle;
    if (target) {
      baseAngle = Math.atan2(target.y - this.player.y, target.x - this.player.x);
      this.player.aimAngle = baseAngle;
    }
    this.player.muzzleFlash = 0.14;
    this.player.recoil = gun.tier === 3 ? 6 : gun.tier === 2 ? 4 : 2.5;
    this.shake = Math.min(10, this.shake + (gun.tier === 3 ? 6.5 : gun.tier === 2 ? 3.0 : 1.2));

    if (this.audio) this.audio.playSfx(gun.sfx || "pistol");

    // Highlight gun briefly in sidebar
    gun.fireFlash = 0.35;

    const totalPellets = gun.pellets + this.player.bonusPellets;
    const spreadRad = (gun.spreadDeg * Math.PI) / 180;

    for (let i = 0; i < totalPellets; i++) {
      let ang = baseAngle;
      if (totalPellets > 1 && spreadRad > 0) {
        const frac = i / (totalPellets - 1) - 0.5;
        ang += frac * spreadRad + (Math.random() - 0.5) * 0.04;
      }
      const isCrit = Math.random() < this.player.critChance;
      const dmg = gun.damage * this.player.dmgMult * (isCrit ? 2.0 : 1.0);

      // Railgun & Thunderbolt emit crisp visual beam flashes!
      if (gun.id === "railgun" || gun.id === "thunderbolt") {
        this.beams.push({
          x1: this.player.x,
          y1: this.player.y,
          x2: this.player.x + Math.cos(ang) * (gun.id === "railgun" ? 520 : 340),
          y2: this.player.y + Math.sin(ang) * (gun.id === "railgun" ? 520 : 340),
          color: gun.id === "railgun" ? "#c4b5fd" : "#22d3ee",
          life: 0.18,
          maxLife: 0.18,
        });
      }

      const style =
        gun.id === "bfg9000" ? "bfg" :
        gun.id === "rocket" || gun.id === "grenade" ? "rocket" :
        gun.id === "plasma" || gun.id === "thunderbolt" ? "plasma" :
        gun.id === "flamer" ? "flame" :
        gun.id === "railgun" ? "rail" :
        gun.id === "shotgun" || gun.id === "ssg" ? "buck" : "tracer";

      const px0 = this.player.x + Math.cos(ang) * 18;
      const py0 = this.player.y + Math.sin(ang) * 18;
      this.projectiles.push({
        x: px0,
        y: py0,
        prevX: px0,
        prevY: py0,
        vx: Math.cos(ang) * gun.speed,
        vy: Math.sin(ang) * gun.speed,
        dmg,
        isCrit,
        pierce: gun.pierce,
        splash: gun.splash,
        burn: gun.burn,
        shieldMult: gun.shieldMult,
        armorPierce: gun.armorPierce,
        knockback: gun.knockback,
        radius: gun.radius,
        color: gun.projColor,
        style,
        isBfg: gun.id === "bfg9000",
        isChain: gun.id === "thunderbolt",
        bfgZapTimer: 0.12,
        life: 1.8,
        hitIds: new Set(),
        splashHitIds: new Set(),
        boomPlayed: false,
      });
    }
  }

  damageEnemy(e, rawDmg, opts = {}) {
    if (e.hp <= 0) return;
    let dmg = rawDmg;

    // Energy shield absorbs damage first (Plasma & Thunderbolt shred shields!)
    if (e.shield > 0) {
      const shieldDmg = dmg * (opts.shieldMult || 1.0);
      if (shieldDmg >= e.shield) {
        const overflow = (shieldDmg - e.shield) / (opts.shieldMult || 1.0);
        e.shield = 0;
        this.spawnFloat(e.x, e.y - 18, "SHIELD BROKEN!", "#38bdf8");
        this.rings.push({ x: e.x, y: e.y, r: 8, maxR: 36, color: "#38bdf8", life: 0.25, maxLife: 0.25 });
        dmg = overflow;
      } else {
        e.shield -= shieldDmg;
        e.hitFlash = 0.1;
        this.spawnFloat(e.x, e.y - 12, `${Math.round(shieldDmg)}`, "#7dd3fc");
        return;
      }
    }

    // Armor mitigation (unless armorPierce like Railgun/Thunderbolt/BFG)
    const armorReduced = dmg > 0 && e.def.armor > 0 && !opts.armorPierce;
    if (armorReduced) {
      dmg *= 1 - e.def.armor;
    }

    if (dmg > 0) {
      e.hp -= dmg;
      e.hitFlash = 0.12;
      const jx = (Math.random() - 0.5) * 18;
      if (opts.isCrit) {
        this.spawnFloat(e.x + jx, e.y - 16, `${Math.round(dmg)}!`, "#fde047", true);
      } else if (armorReduced) {
        this.spawnFloat(e.x + jx, e.y - 12, `${Math.round(dmg)}`, "#94a3b8", false);
      } else if (opts.armorPierce && e.def.armor > 0) {
        this.spawnFloat(e.x + jx, e.y - 14, `${Math.round(dmg)}`, "#c4b5fd", false);
      } else {
        this.spawnFloat(e.x + jx, e.y - 12, `${Math.round(dmg)}`, dmg >= 30 ? "#ffffff" : "#e2e8f0", false);
      }
    }

    if (opts.burn && opts.burn > 0) {
      e.burnTimer = Math.max(e.burnTimer, opts.burn);
      e.burnDps = Math.max(e.burnDps, 12 * this.player.dmgMult);
    }

    if (opts.knockback && opts.knockback > 0) {
      const dx = e.x - this.player.x;
      const dy = e.y - this.player.y;
      const d = Math.hypot(dx, dy) || 1;
      const resist = e.def.boss ? 0.35 : 1.0;
      e.x = Math.max(20, Math.min(ARENA_W - 20, e.x + (dx / d) * opts.knockback * resist));
      e.y = Math.max(20, Math.min(ARENA_H - 20, e.y + (dy / d) * opts.knockback * resist));
    }

    if (e.hp <= 0) {
      this.onEnemyKilled(e);
    }
  }

  onEnemyKilled(e) {
    this.kills++;
    this.spawnBurst(e.x, e.y, e.def.boss ? "#facc15" : "#ef4444", e.def.boss ? 24 : 10);
    this.addDecal(e.x, e.y, "blood", e.def.boss ? 26 : 14);

    // Grant XP -> queue pending Level-Up (NEVER interrupts typing!)
    this.player.xp += e.def.xp;
    while (this.player.xp >= this.player.xpNext) {
      this.player.xp -= this.player.xpNext;
      this.player.level++;
      this.player.pendingLevelUps++;
      this.player.xpNext = Math.round(32 + this.player.level * 24);
      if (this.audio) this.audio.playSfx("levelready");
    }

    // Small chance to drop an HP recovery Medkit (guaranteed on bosses!)
    if (e.def.boss || Math.random() < 0.12) {
      this.medkits.push({
        x: e.x,
        y: e.y,
        delay: 0.55,
        heal: e.def.boss ? 40 : 22,
      });
    }
  }

  spawnBurst(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 40 + Math.random() * 140;
      this.particles.push({
        x, y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        color,
        size: 3 + Math.floor(Math.random() * 4),
        life: 0.25 + Math.random() * 0.3,
      });
    }
  }

  addDecal(x, y, kind, radius) {
    if (this.decals.length >= 45) this.decals.shift();
    this.decals.push({ x, y, kind, r: radius, alpha: kind === "scorch" ? 0.55 : 0.42 });
  }

  spawnFloat(x, y, text, color, big = false) {
    if (this.floats.length > 44) this.floats.shift();
    // Universal de-overlap: nudge upward if another active float is nearby
    let fy = y;
    for (let tries = 0; tries < 6; tries++) {
      const collides = this.floats.some(
        (f) => Math.abs(f.x - x) < 75 && Math.abs(f.y - fy) < 17
      );
      if (!collides) break;
      fy -= 17;
    }
    this.floats.push({ x, y: fy, text, color, big, life: 0.72 });
  }

  currentWpm() {
    const windowSec = 15;
    const cutoff = this.elapsed - windowSec;
    while (this.keystrokeTimes.length > 0 && this.keystrokeTimes[0] < cutoff) {
      this.keystrokeTimes.shift();
    }
    if (this.elapsed < 1.0 || this.keystrokeTimes.length < 3) return null;
    const span = Math.max(1.5, Math.min(windowSec, this.elapsed));
    return Math.round((this.keystrokeTimes.length / 5) / (span / 60));
  }

  averageWpm() {
    if (this.elapsed < 1.0) return 0;
    return Math.round((this.charsTyped / 5) / (this.elapsed / 60));
  }

  update(dt) {
    if (this.state === "GAMEOVER") {
      if (this.gameOverLock > 0) this.gameOverLock = Math.max(0, this.gameOverLock - dt);
      return;
    }
    if (this.state !== "PLAYING") return;

    const dtMs = dt * 1000;
    this.elapsed += dt;
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 28);
    if (this.hurtFlash > 0) this.hurtFlash = Math.max(0, this.hurtFlash - dt);
    if (this.shieldFlash > 0) this.shieldFlash = Math.max(0, this.shieldFlash - dt);
    if (this.volleyFlash > 0) this.volleyFlash = Math.max(0, this.volleyFlash - dt);
    if (this.bannerTimer > 0) this.bannerTimer = Math.max(0, this.bannerTimer - dt);
    if (this.player.invuln > 0) this.player.invuln = Math.max(0, this.player.invuln - dt);
    if (this.player.muzzleFlash > 0) this.player.muzzleFlash = Math.max(0, this.player.muzzleFlash - dt);
    if (this.player.recoil > 0) this.player.recoil = Math.max(0, this.player.recoil - dt * 28);

    // Update primary target for reticle
    this.primaryTarget = this.findBestTarget(this.weapons[0] || { shieldMult: 1, armorPierce: false });

    for (const w of this.weapons) {
      if (w.fireFlash > 0) w.fireFlash = Math.max(0, w.fireFlash - dt);
      if (w.reloadFlash > 0) w.reloadFlash = Math.max(0, w.reloadFlash - dt);
    }

    // Wave progression (escalating enemy QUALITY, steady pace!)
    const newWave = 1 + Math.floor(this.elapsed / 28);
    if (newWave > this.wave) {
      this.wave = newWave;
      this.bannerText = `WAVE ${this.wave} — STRONGER DEMONS APPROACHING`;
      this.bannerTimer = 2.6;
      if (this.wave === 4 && this.bossSpawnedWave < 4) {
        this.bossSpawnedWave = 4;
        this.spawnEnemy("shambler");
      } else if (this.wave >= 5 && this.wave > this.bossSpawnedWave) {
        this.bossSpawnedWave = this.wave;
        this.spawnEnemy("cyberdemon");
      }
    }

    // 1. Evaluate heated non-stop spaceless typing stream -> RELOAD matched guns!
    const evalRes = this.typing.update(dtMs, this.weapons);
    if (evalRes.evaluated) {
      if (evalRes.discarded.length > 0 && evalRes.triggered.length === 0) {
        this.streak = 0;
      }
      if (evalRes.triggered.length > 0) {
        this.wordsMatched += evalRes.triggered.length;
        this.streak += evalRes.triggered.length;
        if (this.streak > this.bestStreak) this.bestStreak = this.streak;
        evalRes.triggered.forEach((hit, idx) => {
          this.reloadWeapon(hit.gun, idx);
        });
      }
    }

    // 1b. Survivor-style Auto-Fire for all loaded guns!
    for (const gun of this.weapons) {
      if (gun.ammo <= 0) continue;
      gun.fireTimer -= dt * this.player.fireRateMult;
      if (gun.fireTimer <= 0 && this.enemies.length > 0) {
        gun.ammo--;
        gun.fireTimer = gun.fireInterval;
        this.fireWeapon(gun);
      }
    }

    // 2. Recharging Player Shield
    if (this.player.shieldCooldown > 0) {
      this.player.shieldCooldown = Math.max(0, this.player.shieldCooldown - dt);
    } else if (this.player.shield < this.player.maxShield) {
      this.player.shield = Math.min(this.player.maxShield, this.player.shield + this.player.shieldRegen * dt);
    }

    // 3. Steady-pace enemy spawning (quality rises, pace stays manageable!)
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && this.enemies.length < 28) {
      this.spawnEnemy();
      // Gently tighten from 1.65s down to 1.10s (never spammy!)
      this.spawnTimer = Math.max(1.10, 1.65 - (this.wave - 1) * 0.08);
    }

    // 4. Update Projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.prevX = p.x;
      p.prevY = p.y;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      if (p.life <= 0 || p.x < -30 || p.x > ARENA_W + 30 || p.y < -30 || p.y > ARENA_H + 30) {
        this.projectiles.splice(i, 1);
        continue;
      }

      // BFG 9000 green plasma tendrils zap nearby enemies while flying!
      if (p.isBfg) {
        p.bfgZapTimer -= dt;
        if (p.bfgZapTimer <= 0) {
          p.bfgZapTimer = 0.14;
          for (const e of this.enemies) {
            if (e.hp <= 0) continue;
            if (Math.hypot(e.x - p.x, e.y - p.y) <= 135) {
              this.beams.push({ x1: p.x, y1: p.y, x2: e.x, y2: e.y, color: "#4ade80", life: 0.12, maxLife: 0.12 });
              this.damageEnemy(e, p.dmg * 0.25, { shieldMult: p.shieldMult, armorPierce: true });
            }
          }
        }
      }

      for (const e of this.enemies) {
        if (e.hp <= 0 || p.hitIds.has(e.id)) continue;
        const hitDist = e.def.size * 0.48 + p.radius;
        if (distPointToSegment(e.x, e.y, p.prevX, p.prevY, p.x, p.y) <= hitDist) {
          p.hitIds.add(e.id);
          if (p.isChain) {
            // Thunderbolt chain-lightning arcs to up to 3 nearby enemies!
            let arcs = 0;
            for (const other of this.enemies) {
              if (other.id === e.id || other.hp <= 0 || arcs >= 3) continue;
              if (Math.hypot(other.x - e.x, other.y - e.y) <= 130) {
                this.beams.push({ x1: e.x, y1: e.y, x2: other.x, y2: other.y, color: "#67e8f9", life: 0.16, maxLife: 0.16 });
                this.damageEnemy(other, p.dmg * 0.55, { shieldMult: p.shieldMult, armorPierce: true });
                arcs++;
              }
            }
          }

          if (p.splash > 0) {
            if (!p.boomPlayed) {
              p.boomPlayed = true;
              if (this.audio) this.audio.playSfx("boom");
              this.addDecal(e.x, e.y, "scorch", Math.min(34, p.splash * 0.32));
              this.rings.push({ x: e.x, y: e.y, r: 10, maxR: p.splash, color: p.color, life: 0.28, maxLife: 0.28 });
              this.spawnBurst(e.x, e.y, p.color, 14);
            }
            for (const other of this.enemies) {
              if (other.hp <= 0 || p.splashHitIds.has(other.id)) continue;
              if (other.id === e.id || Math.hypot(other.x - e.x, other.y - e.y) <= p.splash) {
                p.splashHitIds.add(other.id);
                this.damageEnemy(other, p.dmg, p);
              }
            }
          } else {
            this.damageEnemy(e, p.dmg, p);
          }

          p.pierce--;
          if (p.pierce <= 0) {
            p.life = 0;
            break;
          }
        }
      }
      if (p.life <= 0) {
        this.projectiles.splice(i, 1);
      }
    }

    // 5. Update Enemies (burning DoT, movement toward center, contact damage vs Shield/HP)
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.hp <= 0) {
        this.enemies.splice(i, 1);
        continue;
      }
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);

      if (e.burnTimer > 0) {
        e.burnTimer = Math.max(0, e.burnTimer - dt);
        e.hp -= e.burnDps * dt;
        if (Math.random() < 0.25) {
          this.particles.push({ x: e.x + (Math.random() - 0.5) * 16, y: e.y - 8, vx: 0, vy: -35, color: "#fb923c", size: 3, life: 0.22 });
        }
        if (e.hp <= 0) {
          this.onEnemyKilled(e);
          this.enemies.splice(i, 1);
          continue;
        }
      }

      const dx = this.player.x - e.x;
      const dy = this.player.y - e.y;
      const d = Math.hypot(dx, dy) || 1;
      e.x += (dx / d) * e.def.speed * dt;
      e.y += (dy / d) * e.def.speed * dt;

      // Soft enemy-enemy separation so demons don't stack on identical pixels
      for (let j = i - 1; j >= 0; j--) {
        const o = this.enemies[j];
        if (o.hp <= 0) continue;
        const sx = e.x - o.x;
        const sy = e.y - o.y;
        const sd = Math.hypot(sx, sy);
        const minSep = (e.def.size + o.def.size) * 0.34;
        if (sd > 0.1 && sd < minSep) {
          const push = (minSep - sd) * 0.35;
          e.x += (sx / sd) * push;
          e.y += (sy / sd) * push;
          o.x -= (sx / sd) * push;
          o.y -= (sy / sd) * push;
        }
      }

      if (d < 26 + e.def.size * 0.35 && this.player.invuln <= 0) {
        this.applyPlayerHit(e.def.dmg);
        // Push attacker back slightly after hit
        e.x -= (dx / d) * 42;
        e.y -= (dy / d) * 42;
        if (this.state === "GAMEOVER") return;
      }
    }

    // 6. Update Medkits (pop-in briefly then glide to Slayer to restore HP)
    for (let i = this.medkits.length - 1; i >= 0; i--) {
      const m = this.medkits[i];
      if (m.delay > 0) {
        m.delay -= dt;
      } else {
        const dx = this.player.x - m.x;
        const dy = this.player.y - m.y;
        const d = Math.hypot(dx, dy) || 1;
        m.x += (dx / d) * 320 * dt;
        m.y += (dy / d) * 320 * dt;
        if (d < 24) {
          const healed = Math.min(m.heal, this.player.maxHp - this.player.hp);
          this.player.hp = Math.min(this.player.maxHp, this.player.hp + m.heal);
          if (healed > 0) {
            this.spawnFloat(this.player.x, this.player.y - 26, `+${Math.round(healed)} HP`, "#4ade80");
          } else {
            const shdGain = Math.min(12, this.player.maxShield - this.player.shield);
            this.player.shield = Math.min(this.player.maxShield, this.player.shield + 12);
            this.spawnFloat(
              this.player.x,
              this.player.y - 26,
              shdGain > 0 ? `+${Math.round(shdGain)} SHD` : "FULL HP",
              shdGain > 0 ? "#38bdf8" : "#4ade80"
            );
          }
          if (this.audio) this.audio.playSfx("medkit");
          this.medkits.splice(i, 1);
        }
      }
    }

    // 7. Update Visual FX
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      r.r = r.maxR * (1 - r.life / r.maxLife);
      if (r.life <= 0) this.rings.splice(i, 1);
    }
    for (let i = this.beams.length - 1; i >= 0; i--) {
      this.beams[i].life -= dt;
      if (this.beams[i].life <= 0) this.beams.splice(i, 1);
    }
    for (let i = this.floats.length - 1; i >= 0; i--) {
      const f = this.floats[i];
      f.life -= dt;
      f.y -= 28 * dt;
      if (f.life <= 0) this.floats.splice(i, 1);
    }
  }

  applyPlayerHit(dmg) {
    this.player.invuln = 0.65;
    this.player.shieldCooldown = this.player.shieldDelay;
    this.shake = Math.min(12, this.shake + 7);

    let rem = dmg;
    if (this.player.shield > 0) {
      if (this.player.shield >= rem) {
        this.player.shield -= rem;
        rem = 0;
        this.shieldFlash = 0.28;
        this.rings.push({ x: this.player.x, y: this.player.y, r: 16, maxR: 46, color: "#38bdf8", life: 0.25, maxLife: 0.25 });
        if (this.audio) this.audio.playSfx("shield");
      } else {
        rem -= this.player.shield;
        this.player.shield = 0;
        this.shieldFlash = 0.25;
      }
    }

    if (rem > 0) {
      this.player.hp -= rem;
      this.hurtFlash = 0.32;
      this.spawnBurst(this.player.x, this.player.y, "#ef4444", 12);
      if (this.audio) this.audio.playSfx("hurt");
    }

    if (this.player.hp <= 0) {
      this.player.hp = 0;
      this.gameOverLock = 0.75;
      this.state = "GAMEOVER";
    }
  }
}
