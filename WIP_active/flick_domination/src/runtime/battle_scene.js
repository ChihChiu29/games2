import Phaser from 'phaser';
import { FlickTracker } from '../core/flick_input.js';
import { tabletopSfx } from '../core/tabletop_sfx.js';
import { vibrateTick } from '../core/haptics.js';
import trayBgUrl from '../assets/sprites/battle_tray_bg.jpg';
import greenUnitUrl from '../assets/sprites/unit_infantry_green.png';
import tanUnitUrl from '../assets/sprites/unit_infantry_tan.png';

// Inner felt playfield bounds inside battle_tray_bg.jpg (normalized 0..1)
const TRAY_INSET = {
  left: 0.068,
  right: 0.068,
  top: 0.046,
  bottom: 0.046,
};

const PHYSICS = {
  substeps: 2,
  launchScale: 0.92,
  maxLaunchSpeed: 2150,
  feltDampingPerSec: 2.35, // exponential decay rate
  coulombDrag: 135, // steady felt friction so discs settle crisply
  stopSpeed: 14,
  wallRestitution: 0.68,
  discRestitution: 0.86,
};

export class TacticalFlickScene extends Phaser.Scene {
  constructor() {
    super('tactical-flick');
    this.flick = new FlickTracker();
    this.units = [];
    this.arena = { x: 0, y: 0, w: 0, h: 0 };
    this.discRadius = 42;
    this.bgImage = null;
    this.vfxLayer = null;
    this.activeRings = [];
    this.hintText = null;
    this.hintTween = null;
  }

  preload() {
    if (!this.textures.exists('tray-bg')) {
      this.load.image('tray-bg', trayBgUrl);
    }
    if (!this.textures.exists('unit-green')) {
      this.load.image('unit-green', greenUnitUrl);
    }
    if (!this.textures.exists('unit-tan')) {
      this.load.image('unit-tan', tanUnitUrl);
    }
  }

  create() {
    this.cameras.main.setBackgroundColor('#241811');

    this.bgImage = this.add.image(0, 0, 'tray-bg').setOrigin(0.5, 0.5).setDepth(0);
    this.vfxLayer = this.add.graphics().setDepth(4);

    this._createUnits();
    this._layoutBoard(this.scale.width, this.scale.height);
    this.resetPositions();

    this.hintText = this.add
      .text(0, 0, '', {
        fontFamily: 'Georgia, serif',
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#f5ead2',
        stroke: '#2b1d12',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(20)
      .setAlpha(0);

    this._bindInput();

    this.scale.on('resize', (gameSize) => {
      this._layoutBoard(gameSize.width, gameSize.height);
    });
  }

  _createUnits() {
    const specs = [
      { id: 'green-1', team: 'green', texture: 'unit-green', defaultRot: 0 },
      { id: 'tan-1', team: 'tan', texture: 'unit-tan', defaultRot: Math.PI },
    ];

    this.units = specs.map((spec) => {
      const shadow = this.add.graphics().setDepth(2);
      const sprite = this.add.image(0, 0, spec.texture).setOrigin(0.5, 0.5).setDepth(6);
      return {
        ...spec,
        sprite,
        shadow,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        rot: spec.defaultRot,
        targetRot: spec.defaultRot,
      };
    });
  }

  _layoutBoard(viewW, viewH) {
    const tex = this.textures.get('tray-bg').getSourceImage();
    const imgW = tex?.width || 720;
    const imgH = tex?.height || 1280;

    // Cover/fit cleanly so the walnut frame stays visible on both mobile 9:16 and desktop
    const scale = Math.min(viewW / imgW, viewH / imgH);
    const drawW = imgW * scale;
    const drawH = imgH * scale;
    const cx = viewW * 0.5;
    const cy = viewH * 0.5;

    this.bgImage.setPosition(cx, cy).setDisplaySize(drawW, drawH);

    const left = cx - drawW * 0.5 + drawW * TRAY_INSET.left;
    const right = cx + drawW * 0.5 - drawW * TRAY_INSET.right;
    const top = cy - drawH * 0.5 + drawH * TRAY_INSET.top;
    const bottom = cy + drawH * 0.5 - drawH * TRAY_INSET.bottom;

    const prevArena = this.arena;
    const nextArena = {
      x: left,
      y: top,
      w: Math.max(120, right - left),
      h: Math.max(180, bottom - top),
      right,
      bottom,
    };

    // Scale disc size proportionally to arena width (matches golden_style.jpg scale)
    this.discRadius = Math.max(24, Math.min(54, nextArena.w * 0.118));
    const displayDiameter = this.discRadius * 2.12; // accounts for 6% transparent sprite padding

    this.units.forEach((u) => {
      if (prevArena.w > 0 && prevArena.h > 0) {
        const nx = (u.x - prevArena.x) / prevArena.w;
        const ny = (u.y - prevArena.y) / prevArena.h;
        u.x = Phaser.Math.Clamp(
          nextArena.x + nx * nextArena.w,
          nextArena.x + this.discRadius,
          nextArena.right - this.discRadius
        );
        u.y = Phaser.Math.Clamp(
          nextArena.y + ny * nextArena.h,
          nextArena.y + this.discRadius,
          nextArena.bottom - this.discRadius
        );
      }
      u.sprite.setDisplaySize(displayDiameter, displayDiameter);
      this._redrawShadow(u);
    });

    this.arena = nextArena;
  }

  resetPositions() {
    const cx = this.arena.x + this.arena.w * 0.5;
    const green = this.units.find((u) => u.team === 'green');
    const tan = this.units.find((u) => u.team === 'tan');

    if (green) {
      green.x = cx;
      green.y = this.arena.bottom - this.arena.h * 0.16;
      green.vx = 0;
      green.vy = 0;
      green.rot = 0;
      green.targetRot = 0;
      this._syncUnitVisual(green);
    }

    if (tan) {
      tan.x = cx;
      tan.y = this.arena.y + this.arena.h * 0.16;
      tan.vx = 0;
      tan.vy = 0;
      tan.rot = Math.PI;
      tan.targetRot = Math.PI;
      this._syncUnitVisual(tan);
    }

    this.flick.cancel();
  }

  _redrawShadow(u) {
    u.shadow.clear();
    u.shadow.fillStyle(0x16110b, 0.34);
    u.shadow.fillCircle(0, 0, this.discRadius * 1.02);
  }

  _syncUnitVisual(u) {
    u.sprite.setPosition(u.x, u.y).setRotation(u.rot);
    // Warm overhead brass-lamp shadow offset slightly down-right
    const speed = Math.hypot(u.vx, u.vy);
    const lift = Math.min(4, speed / 450);
    u.shadow.setPosition(u.x + 4 + lift, u.y + 6 + lift);
  }

  _bindInput() {
    this.input.on('pointerdown', (pointer) => {
      // Generous mobile hit radius so flicks starting slightly behind a disc still catch it
      const hitRadius = this.discRadius * 1.85;
      let nearest = null;
      let nearestDist = hitRadius;
      for (const u of this.units) {
        const d = Math.hypot(pointer.x - u.x, pointer.y - u.y);
        if (d <= nearestDist) {
          nearest = u;
          nearestDist = d;
        }
      }
      if (!nearest) return;

      // Only allow flicking a settled (or nearly settled) unit
      if (Math.hypot(nearest.vx, nearest.vy) > 40) return;

      this.flick.begin(pointer.id, pointer.x, pointer.y, pointer.event?.timeStamp || performance.now(), nearest.id);
    });

    this.input.on('pointermove', (pointer) => {
      if (!this.flick.active || pointer.id !== this.flick.pointerId) return;
      const res = this.flick.move(pointer.id, pointer.x, pointer.y, pointer.event?.timeStamp || performance.now());
      if (res.expired) {
        const unit = this.units.find((u) => u.id === res.targetId);
        tabletopSfx.playFizzle();
        vibrateTick('light');
        if (unit) this._showHint(unit.x, unit.y - this.discRadius - 18, 'FLICK — DON’T DRAG');
      }
    });

    const handleRelease = (pointer) => {
      if (!this.flick.active || pointer.id !== this.flick.pointerId) return;
      const res = this.flick.end(pointer.id, pointer.x, pointer.y, pointer.event?.timeStamp || performance.now());
      const unit = this.units.find((u) => u.id === res.targetId);
      if (!unit) return;

      if (!res.ok) {
        if (res.reason === 'too_slow' || res.reason === 'not_straight') {
          tabletopSfx.playFizzle();
          vibrateTick('light');
          const msg = res.reason === 'not_straight' ? 'FLICK STRAIGHT' : 'FLICK FASTER';
          this._showHint(unit.x, unit.y - this.discRadius - 18, msg);
        }
        return;
      }

      const speed = Math.min(PHYSICS.maxLaunchSpeed, res.speed * PHYSICS.launchScale);
      unit.vx = res.dirX * speed;
      unit.vy = res.dirY * speed;
      // Rotate soldier to face launch direction (sprite faces UP = -PI/2)
      unit.targetRot = res.angleRad + Math.PI / 2;

      tabletopSfx.playFlick(res.power);
      vibrateTick(res.power > 0.65 ? 'medium' : 'light');
      this._spawnRing(unit.x, unit.y, this.discRadius * 0.85, this.discRadius * 1.65, 0xf3e4be, 0.45, 220);
    };

    this.input.on('pointerup', handleRelease);
    this.input.on('pointerupoutside', handleRelease);
  }

  _showHint(x, y, label) {
    if (!this.hintText) return;
    const clampedX = Phaser.Math.Clamp(x, this.arena.x + 88, this.arena.right - 88);
    const clampedY = Phaser.Math.Clamp(y, this.arena.y + 32, this.arena.bottom - 32);
    this.hintText.setText(label).setPosition(clampedX, clampedY).setAlpha(0.95);
    if (this.hintTween) this.hintTween.stop();
    this.hintTween = this.tweens.add({
      targets: this.hintText,
      y: clampedY - 14,
      alpha: 0,
      duration: 680,
      ease: 'Cubic.Out',
    });
  }

  _spawnRing(x, y, startR, endR, color, alpha, durationMs) {
    this.activeRings.push({
      x,
      y,
      startR,
      endR,
      color,
      alpha,
      age: 0,
      durationMs,
    });
  }

  update(_time, deltaMs) {
    const dt = Math.min(0.033, deltaMs / 1000);
    const stepDt = dt / PHYSICS.substeps;

    for (let s = 0; s < PHYSICS.substeps; s += 1) {
      this._stepPhysics(stepDt);
    }

    // Smoothly turn soldiers toward movement facing & sync sprites
    for (const u of this.units) {
      const diff = Phaser.Math.Angle.Wrap(u.targetRot - u.rot);
      u.rot += diff * Math.min(1, dt * 16);
      this._syncUnitVisual(u);
    }

    this._renderVfx(deltaMs);
  }

  _stepPhysics(dt) {
    const r = this.discRadius;
    const { x: minX, y: minY, right: maxX, bottom: maxY } = this.arena;

    for (const u of this.units) {
      const speed = Math.hypot(u.vx, u.vy);
      if (speed <= 0) continue;

      u.x += u.vx * dt;
      u.y += u.vy * dt;

      // Felt friction: exponential + steady Coulomb drag
      const expFactor = Math.exp(-PHYSICS.feltDampingPerSec * dt);
      let nextSpeed = speed * expFactor - PHYSICS.coulombDrag * dt;
      if (nextSpeed <= PHYSICS.stopSpeed) {
        u.vx = 0;
        u.vy = 0;
      } else {
        const scale = nextSpeed / speed;
        u.vx *= scale;
        u.vy *= scale;
      }

      // Walnut tray cushion collisions
      let wallImpact = 0;
      if (u.x - r < minX) {
        u.x = minX + r;
        wallImpact = Math.max(wallImpact, Math.abs(u.vx));
        u.vx = Math.abs(u.vx) * PHYSICS.wallRestitution;
      } else if (u.x + r > maxX) {
        u.x = maxX - r;
        wallImpact = Math.max(wallImpact, Math.abs(u.vx));
        u.vx = -Math.abs(u.vx) * PHYSICS.wallRestitution;
      }

      if (u.y - r < minY) {
        u.y = minY + r;
        wallImpact = Math.max(wallImpact, Math.abs(u.vy));
        u.vy = Math.abs(u.vy) * PHYSICS.wallRestitution;
      } else if (u.y + r > maxY) {
        u.y = maxY - r;
        wallImpact = Math.max(wallImpact, Math.abs(u.vy));
        u.vy = -Math.abs(u.vy) * PHYSICS.wallRestitution;
      }

      if (wallImpact > 85) {
        const intensity = Math.min(1, wallImpact / 1200);
        tabletopSfx.playWoodBounce(intensity);
        vibrateTick(intensity > 0.6 ? 'medium' : 'light');
      }
    }

    // Equal-mass circular plastic war-disc collisions
    for (let i = 0; i < this.units.length; i += 1) {
      for (let j = i + 1; j < this.units.length; j += 1) {
        const a = this.units[i];
        const b = this.units[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const minDist = r * 2;
        if (dist >= minDist || dist === 0) continue;

        const nx = dx / dist;
        const ny = dy / dist;
        const overlap = (minDist - dist) * 0.5;
        a.x -= nx * overlap;
        a.y -= ny * overlap;
        b.x += nx * overlap;
        b.y += ny * overlap;

        const rvx = b.vx - a.vx;
        const rvy = b.vy - a.vy;
        const relNormal = rvx * nx + rvy * ny;
        if (relNormal >= 0) continue;

        const impulse = (-(1 + PHYSICS.discRestitution) * relNormal) * 0.5;
        a.vx -= impulse * nx;
        a.vy -= impulse * ny;
        b.vx += impulse * nx;
        b.vy += impulse * ny;

        const impactSpeed = Math.abs(relNormal);
        if (impactSpeed > 60) {
          const intensity = Math.min(1, impactSpeed / 1100);
          tabletopSfx.playPlasticClack(intensity);
          vibrateTick(intensity > 0.55 ? 'heavy' : 'medium');
          const hitX = (a.x + b.x) * 0.5;
          const hitY = (a.y + b.y) * 0.5;
          this._spawnRing(hitX, hitY, r * 0.25, r * (1.2 + intensity * 0.9), 0xfff3d1, 0.85, 260);
        }
      }
    }
  }

  _renderVfx(deltaMs) {
    this.vfxLayer.clear();
    for (let i = this.activeRings.length - 1; i >= 0; i -= 1) {
      const ring = this.activeRings[i];
      ring.age += deltaMs;
      if (ring.age >= ring.durationMs) {
        this.activeRings.splice(i, 1);
        continue;
      }
      const t = ring.age / ring.durationMs;
      const ease = 1 - (1 - t) * (1 - t);
      const radius = ring.startR + (ring.endR - ring.startR) * ease;
      const alpha = ring.alpha * (1 - t);
      this.vfxLayer.lineStyle(3 * (1 - t * 0.5), ring.color, alpha);
      this.vfxLayer.strokeCircle(ring.x, ring.y, radius);
    }
  }
}
