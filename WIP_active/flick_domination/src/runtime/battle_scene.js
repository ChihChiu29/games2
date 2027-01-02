import Phaser from 'phaser';
import { FlickTracker } from '../core/flick_input.js';
import {
  createDefaultBattleMap,
  generateBattleMap,
  sampleTerrainAt,
  getShooterRangeMultiplier,
  getShellRangeCostMultiplier,
  getTargetKnockbackMultiplier,
  resolveCircleWallCollision,
} from '../core/terrain_map.js';
import {
  createTurnState,
  resetUnitBudgetsForTurn,
  canUnitAct,
  unitHasAnyAction,
  spendUnitAction,
  pickPreferredModeForUnit,
  teamHasActionsRemaining,
  findNextActionableUnit,
  checkBattleWinner,
  advanceTurnState,
} from '../core/turn_rules.js';
import { tabletopSfx } from '../core/tabletop_sfx.js';
import { vibrateTick } from '../core/haptics.js';

import trayBgUrl from '../assets/sprites/battle_tray_bg.jpg';
import greenUnitUrl from '../assets/sprites/unit_infantry_green.png';
import tanUnitUrl from '../assets/sprites/unit_infantry_tan.png';
import hillUrl from '../assets/sprites/terrain_hill.png';
import wallUrl from '../assets/sprites/terrain_wall.png';
import bridgeUrl from '../assets/sprites/terrain_bridge.png';
import treesUrl from '../assets/sprites/terrain_trees.png';

const PHYSICS = {
  substeps: 2,
  discRadius: 46,
  launchScale: 0.96,
  maxLaunchSpeed: 2200,
  feltDampingPerSec: 2.15,
  coulombDrag: 130,
  stopSpeed: 16,
  wallRestitution: 0.68,
  discRestitution: 0.86,
  shotMinSpeed: 980,
  shotMaxSpeed: 1920,
  shotMaxRange: 980,
  shotKnockback: 620,
};

export class TacticalFlickScene extends Phaser.Scene {
  constructor() {
    super('tactical-flick');
    this.map = createDefaultBattleMap();
    this.flick = new FlickTracker();
    this.units = [];
    this.projectiles = [];
    this.rings = [];
    this.particles = [];
    this.terrainObjects = [];
    this.treeSprites = [];

    this.selectedUnitId = 'green-1';
    this.actionMode = 'move'; // 'move' | 'shoot'
    this.turn = createTurnState('green');
    this.pendingTurnCheck = false;
    this.autoTurnTimer = null;
    this.turnBannerSeq = 0;
    this.followTarget = null; // unit or projectile currently followed by camera

    this.pointerIntent = null; // null | 'flick-selected' | 'tap-unit' | 'pan'
    this.activePointerId = null;
    this.panStart = { x: 0, y: 0, scrollX: 0, scrollY: 0 };
    this.tapCandidateId = null;

    this.onStateChange = null;
    this.lastEmitMs = 0;
    this.pulseClock = 0;

    this.vfxLow = null;
    this.vfxHigh = null;
    this.hintText = null;
    this.hintTween = null;
  }

  init(data) {
    if (data?.onStateChange) {
      this.onStateChange = data.onStateChange;
    }
  }

  preload() {
    if (!this.textures.exists('tray-bg')) this.load.image('tray-bg', trayBgUrl);
    if (!this.textures.exists('unit-green')) this.load.image('unit-green', greenUnitUrl);
    if (!this.textures.exists('unit-tan')) this.load.image('unit-tan', tanUnitUrl);
    if (!this.textures.exists('terrain-hill')) this.load.image('terrain-hill', hillUrl);
    if (!this.textures.exists('terrain-wall')) this.load.image('terrain-wall', wallUrl);
    if (!this.textures.exists('terrain-bridge')) this.load.image('terrain-bridge', bridgeUrl);
    if (!this.textures.exists('terrain-trees')) this.load.image('terrain-trees', treesUrl);
  }

  create() {
    const cam = this.cameras.main;
    cam.setBackgroundColor('#241811');
    cam.setBounds(0, 0, this.map.width, this.map.height);

    this._buildFeltAndWalnutBoard();

    this.vfxLow = this.add.graphics().setDepth(5);
    this.vfxHigh = this.add.graphics().setDepth(14);

    this._createUnits();
    this._buildTerrainForCurrentMap();

    this.hintText = this.add
      .text(0, 0, '', {
        fontFamily: 'Georgia, serif',
        fontSize: '20px',
        fontStyle: 'bold',
        color: '#f5ead2',
        stroke: '#241811',
        strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setDepth(20)
      .setAlpha(0);

    this._applyResponsiveZoom();
    this.resetBoard({ rerollMap: false });
    this._bindInput();

    this.scale.on('resize', () => {
      this._applyResponsiveZoom();
      this._clampCamera();
      this._emitState(true);
    });
  }

  _applyResponsiveZoom() {
    const cam = this.cameras.main;
    if (!cam) return;
    // Show ~860 world units across the phone width so your squad + nearby terrain read cleanly
    const targetVisibleW = 860;
    const zoom = Phaser.Math.Clamp(this.scale.width / targetVisibleW, 0.36, 1.0);
    cam.setZoom(zoom);
  }

  _buildFeltAndWalnutBoard() {
    const { width, height, border } = this.map;

    // Extract pure inner felt patch from battle_tray_bg.jpg into a seamless tile texture
    if (!this.textures.exists('felt-tile')) {
      const src = this.textures.get('tray-bg').getSourceImage();
      const fw = Math.floor(src.width * 0.72);
      const fh = Math.floor(src.height * 0.72);
      const sx = Math.floor(src.width * 0.14);
      const sy = Math.floor(src.height * 0.14);
      const canvasTex = this.textures.createCanvas('felt-tile', fw, fh);
      const ctx = canvasTex.getContext();
      ctx.drawImage(src, sx, sy, fw, fh, 0, 0, fw, fh);
      canvasTex.refresh();
    }

    // Seamless wool felt playfield (scaled cleanly from inner felt so zero tiling seams appear)
    this.add
      .image(width * 0.5, height * 0.5, 'felt-tile')
      .setDisplaySize(width - border * 2, height - border * 2)
      .setDepth(0);

    // Rich walnut tray perimeter frame + inner bevel shadow
    const frame = this.add.graphics().setDepth(12);
    // Outer walnut wood rails
    frame.fillStyle(0x462b1a, 1);
    frame.fillRect(0, 0, width, border);
    frame.fillRect(0, height - border, width, border);
    frame.fillRect(0, 0, border, height);
    frame.fillRect(width - border, 0, border, height);

    // Subtle wood highlight bevel on outer rim
    frame.lineStyle(4, 0x6b452a, 0.8);
    frame.strokeRect(4, 4, width - 8, height - 8);

    // Inner dark walnut lip
    frame.lineStyle(8, 0x26150b, 0.95);
    frame.strokeRect(border - 4, border - 4, width - border * 2 + 8, height - border * 2 + 8);

    // Soft inner shadow cast by walnut tray onto the wool felt
    const innerShadow = this.add.graphics().setDepth(1);
    for (let i = 0; i < 4; i += 1) {
      innerShadow.lineStyle(8, 0x16110b, 0.18 - i * 0.04);
      const inset = border + 4 + i * 7;
      innerShadow.strokeRect(inset, inset, width - inset * 2, height - inset * 2);
    }
  }

  _clearTerrainVisuals() {
    for (const obj of this.terrainObjects) {
      if (obj && !obj.destroyed) obj.destroy();
    }
    this.terrainObjects = [];
    this.treeSprites = [];
  }

  _buildTerrainForCurrentMap() {
    this._clearTerrainVisuals();
    this._buildRiverLayer();
    this._buildTerrainSprites();
    this._buildTreeCanopies();
  }

  _buildRiverLayer() {
    const pts = this.map.river?.points || [];
    const hw = this.map.river?.halfWidth || 0;
    if (pts.length < 2 || hw <= 0) return;

    const g = this.add.graphics().setDepth(1.5);
    this.terrainObjects.push(g);

    const drawRibbon = (strokeWidth, color, alpha) => {
      g.lineStyle(strokeWidth, color, alpha);
      g.beginPath();
      g.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i += 1) {
        g.lineTo(pts[i].x, pts[i].y);
      }
      g.strokePath();
    };

    // Painted tabletop sandy bank, dark water edge, slate-blue body, light current
    drawRibbon(hw * 2 + 24, 0x8f825e, 0.55);
    drawRibbon(hw * 2 + 6, 0x273c47, 0.85);
    drawRibbon(hw * 2 - 8, 0x3b6070, 0.94);
    drawRibbon(hw * 1.15, 0x527d8f, 0.55);
    drawRibbon(hw * 0.35, 0x7ba4b5, 0.35);
  }

  _buildTerrainSprites() {
    // Terraced olive hills
    for (const hill of this.map.hills) {
      const shadow = this.add.graphics().setDepth(1.8);
      shadow.fillStyle(0x16110b, 0.28);
      shadow.fillEllipse(hill.x + 8, hill.y + 10, hill.rx * 2.04, hill.ry * 2.04);
      this.terrainObjects.push(shadow);

      const img = this.add
        .image(hill.x, hill.y, 'terrain-hill')
        .setDisplaySize(hill.rx * 2.1, hill.ry * 2.1)
        .setRotation(hill.angle)
        .setDepth(2);
      this.terrainObjects.push(img);
    }

    // Stone bridge over river
    for (const bridge of this.map.bridges) {
      const shadow = this.add.graphics().setDepth(2.6);
      shadow.fillStyle(0x11171b, 0.36);
      shadow.save();
      shadow.translateCanvas(bridge.x + 7, bridge.y + 9);
      shadow.rotateCanvas(bridge.angle);
      shadow.fillRect(-bridge.w * 0.5, -bridge.h * 0.5, bridge.w, bridge.h);
      shadow.restore();
      this.terrainObjects.push(shadow);

      const img = this.add
        .image(bridge.x, bridge.y, 'terrain-bridge')
        .setDisplaySize(bridge.w, bridge.h)
        .setRotation(bridge.angle)
        .setDepth(3);
      this.terrainObjects.push(img);
    }

    // Solid gray stone barricade walls
    for (const wall of this.map.walls) {
      const shadow = this.add.graphics().setDepth(3.6);
      shadow.fillStyle(0x16110b, 0.42);
      shadow.save();
      shadow.translateCanvas(wall.x + 6, wall.y + 8);
      shadow.rotateCanvas(wall.angle);
      shadow.fillRect(-wall.w * 0.5, -wall.h * 0.5, wall.w, wall.h);
      shadow.restore();
      this.terrainObjects.push(shadow);

      const img = this.add
        .image(wall.x, wall.y, 'terrain-wall')
        .setDisplaySize(wall.w, wall.h * 1.18)
        .setRotation(wall.angle)
        .setDepth(4);
      this.terrainObjects.push(img);
    }
  }

  _buildTreeCanopies() {
    this.treeSprites = this.map.trees.map((cluster) => {
      const shadow = this.add.graphics().setDepth(8.4);
      shadow.fillStyle(0x16110b, 0.3);
      shadow.fillCircle(cluster.x + 7, cluster.y + 9, cluster.r * 1.02);
      this.terrainObjects.push(shadow);

      const sprite = this.add
        .image(cluster.x, cluster.y, 'terrain-trees')
        .setDisplaySize(cluster.r * 2.18, cluster.r * 2.18)
        .setDepth(9);
      this.terrainObjects.push(sprite);

      return { cluster, sprite };
    });
  }

  _createUnits() {
    const displayDiameter = PHYSICS.discRadius * 2.12;
    this.units = this.map.spawns.map((spawn) => {
      const shadow = this.add.graphics().setDepth(6);
      shadow.fillStyle(0x16110b, 0.36);
      shadow.fillCircle(0, 0, PHYSICS.discRadius * 1.02);

      const texture = spawn.team === 'green' ? 'unit-green' : 'unit-tan';
      const sprite = this.add
        .image(spawn.x, spawn.y, texture)
        .setDisplaySize(displayDiameter, displayDiameter)
        .setOrigin(0.5, 0.5)
        .setDepth(7);

      const hpGfx = this.add.graphics().setDepth(8);

      return {
        id: spawn.id,
        team: spawn.team,
        spawnX: spawn.x,
        spawnY: spawn.y,
        spawnRot: spawn.rot,
        x: spawn.x,
        y: spawn.y,
        vx: 0,
        vy: 0,
        rot: spawn.rot,
        targetRot: spawn.rot,
        recoilX: 0,
        recoilY: 0,
        hp: 3,
        maxHp: 3,
        movesLeft: 0,
        shotsLeft: 0,
        alive: true,
        lastTerrain: 'felt',
        sprite,
        shadow,
        hpGfx,
      };
    });
  }

  resetBoard({ rerollMap = false, seed = null, biome = null } = {}) {
    if (rerollMap) {
      const nextSeed = seed ?? ((Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0);
      this.map = generateBattleMap(nextSeed, biome);
      this._buildTerrainForCurrentMap();
    }

    this.projectiles = [];
    this.rings = [];
    this.particles = [];
    this.flick.cancel();
    if (this.autoTurnTimer) {
      this.autoTurnTimer.remove(false);
      this.autoTurnTimer = null;
    }
    this.pendingTurnCheck = false;
    this.followTarget = null;
    this.turn = createTurnState('green');
    this.turnBannerSeq += 1;
    this.actionMode = 'move';

    for (const u of this.units) {
      u.x = u.spawnX;
      u.y = u.spawnY;
      u.vx = 0;
      u.vy = 0;
      u.rot = u.spawnRot;
      u.targetRot = u.spawnRot;
      u.recoilX = 0;
      u.recoilY = 0;
      u.hp = u.maxHp;
      u.alive = true;
      u.lastTerrain = sampleTerrainAt(this.map, u.x, u.y).type;
      u.sprite.setVisible(true).setAlpha(1).clearTint();
      u.shadow.setVisible(true);
      u.hpGfx.setVisible(true);
    }

    resetUnitBudgetsForTurn(this.units, this.turn.activeTeam);
    const first = findNextActionableUnit(this.units, this.turn.activeTeam, 'green-1');
    this.selectedUnitId = first ? first.id : null;
    for (const u of this.units) this._syncUnitVisual(u);

    this.focusWorldPoint(750, 1840);
    this._emitState(true);
  }

  _isPhysicsActive() {
    if (this.projectiles.length > 0) return true;
    return this.units.some((u) => u.alive && Math.hypot(u.vx, u.vy) > 12);
  }

  endTurn(auto = false) {
    if (this.turn.winner) return;
    if (!auto && this._isPhysicsActive()) return;
    if (this.autoTurnTimer) {
      this.autoTurnTimer.remove(false);
      this.autoTurnTimer = null;
    }
    this.pendingTurnCheck = false;
    this.flick.cancel();

    const result = advanceTurnState(this.turn, this.units);
    if (result.ended) {
      this.selectedUnitId = null;
      for (const u of this.units) this._syncUnitVisual(u);
      this._emitState(true);
      return;
    }

    this.turnBannerSeq += 1;
    const nextUnit = findNextActionableUnit(this.units, this.turn.activeTeam);
    this.selectedUnitId = nextUnit ? nextUnit.id : null;
    this.actionMode = pickPreferredModeForUnit(nextUnit, 'move');
    for (const u of this.units) this._syncUnitVisual(u);

    if (nextUnit) {
      this.focusWorldPoint(nextUnit.x, nextUnit.y);
      this._spawnRing(
        nextUnit.x,
        nextUnit.y,
        PHYSICS.discRadius * 0.9,
        PHYSICS.discRadius * 1.6,
        this.turn.activeTeam === 'green' ? 0x9cc05e : 0xe8c47a,
        0.8,
        280,
      );
    }
    vibrateTick('light');
    this._emitState(true);
  }

  setActionMode(mode) {
    if (mode !== 'move' && mode !== 'shoot') return;
    const sel = this.units.find((u) => u.id === this.selectedUnitId && u.alive);
    if (sel && !canUnitAct(this.turn, sel, mode)) {
      tabletopSfx.playFizzle();
      this._showHint(
        sel.x,
        sel.y - PHYSICS.discRadius - 20,
        mode === 'move' ? 'ALREADY MOVED' : 'ALREADY SHOT',
      );
      return;
    }
    if (this.actionMode === mode) return;
    this.actionMode = mode;
    vibrateTick('light');
    this._emitState(true);
  }

  focusWorldPoint(wx, wy) {
    const cam = this.cameras.main;
    if (!cam) return;
    this.followTarget = null;
    cam.centerOn(wx, wy);
    this._clampCamera();
    this._emitState(true);
  }

  _clampCamera() {
    const cam = this.cameras.main;
    if (!cam) return;
    cam.preRender();
  }

  _syncUnitVisual(u) {
    if (!u.alive) {
      u.sprite.setVisible(false);
      u.shadow.setVisible(false);
      u.hpGfx.setVisible(false);
      return;
    }

    const vx = u.x + u.recoilX;
    const vy = u.y + u.recoilY;
    const isActiveTeam = u.team === this.turn.activeTeam && !this.turn.winner;
    const exhausted = isActiveTeam && !unitHasAnyAction(u);
    u.sprite.setPosition(vx, vy).setRotation(u.rot).setAlpha(exhausted ? 0.68 : 1);

    const speed = Math.hypot(u.vx, u.vy);
    const lift = Math.min(5, speed / 420);
    u.shadow.setPosition(vx + 5 + lift, vy + 7 + lift);

    // Draw HP pips below the war-disc + MOVE/SHOOT readiness dots for active team
    u.hpGfx.clear();
    const pipSpacing = 12;
    const startX = vx - ((u.maxHp - 1) * pipSpacing) * 0.5;
    const pipY = vy + PHYSICS.discRadius + 10;
    for (let i = 0; i < u.maxHp; i += 1) {
      const filled = i < u.hp;
      u.hpGfx.fillStyle(filled ? (u.team === 'green' ? 0x9cc05e : 0xe8c47a) : 0x241811, filled ? 0.95 : 0.65);
      u.hpGfx.lineStyle(1.5, 0x241811, 0.9);
      u.hpGfx.fillCircle(startX + i * pipSpacing, pipY, 4);
      u.hpGfx.strokeCircle(startX + i * pipSpacing, pipY, 4);
    }

    if (isActiveTeam) {
      const badgeY = vy - PHYSICS.discRadius - 10;
      // Left dot: MOVE ready (olive), Right dot: SHOOT ready (crimson-amber)
      u.hpGfx.fillStyle(u.movesLeft > 0 ? 0x8eb354 : 0x2a1d14, u.movesLeft > 0 ? 0.98 : 0.72);
      u.hpGfx.lineStyle(1.5, u.movesLeft > 0 ? 0xe5c67a : 0x5c4430, 0.95);
      u.hpGfx.fillCircle(vx - 8, badgeY, 4.5);
      u.hpGfx.strokeCircle(vx - 8, badgeY, 4.5);

      u.hpGfx.fillStyle(u.shotsLeft > 0 ? 0xe5643c : 0x2a1d14, u.shotsLeft > 0 ? 0.98 : 0.72);
      u.hpGfx.lineStyle(1.5, u.shotsLeft > 0 ? 0xf6c27b : 0x5c4430, 0.95);
      u.hpGfx.fillCircle(vx + 8, badgeY, 4.5);
      u.hpGfx.strokeCircle(vx + 8, badgeY, 4.5);
    }
  }

  _findUnitNear(wx, wy, maxRadius) {
    let best = null;
    let bestDist = maxRadius;
    for (const u of this.units) {
      if (!u.alive) continue;
      const d = Math.hypot(wx - u.x, wy - u.y);
      if (d <= bestDist) {
        best = u;
        bestDist = d;
      }
    }
    return best;
  }

  _bindInput() {
    this.input.on('pointerdown', (pointer) => {
      if (this.activePointerId !== null) return;
      this.activePointerId = pointer.id;
      const cam = this.cameras.main;
      const wp = cam.getWorldPoint(pointer.x, pointer.y);
      const nowMs = pointer.event?.timeStamp || performance.now();

      const selected = this.units.find((u) => u.id === this.selectedUnitId && u.alive);
      if (
        !this.turn.winner &&
        !this._isPhysicsActive() &&
        selected &&
        selected.team === this.turn.activeTeam &&
        Math.hypot(wp.x - selected.x, wp.y - selected.y) <= PHYSICS.discRadius * 1.95
      ) {
        if (Math.hypot(selected.vx, selected.vy) <= 45) {
          this.pointerIntent = 'flick-selected';
          this.flick.begin(pointer.id, pointer.x, pointer.y, nowMs, selected.id);
          return;
        }
      }

      const tappedOther = this._findUnitNear(wp.x, wp.y, PHYSICS.discRadius * 1.35);
      this.panStart = { x: pointer.x, y: pointer.y, scrollX: cam.scrollX, scrollY: cam.scrollY };
      if (tappedOther) {
        this.pointerIntent = 'tap-unit';
        this.tapCandidateId = tappedOther.id;
      } else {
        this.pointerIntent = 'pan';
        this.followTarget = null;
      }
    });

    this.input.on('pointermove', (pointer) => {
      if (pointer.id !== this.activePointerId) return;
      const nowMs = pointer.event?.timeStamp || performance.now();

      if (this.pointerIntent === 'flick-selected') {
        const res = this.flick.move(pointer.id, pointer.x, pointer.y, nowMs);
        if (res.expired) {
          const unit = this.units.find((u) => u.id === res.targetId);
          tabletopSfx.playFizzle();
          vibrateTick('light');
          if (unit) this._showHint(unit.x, unit.y - PHYSICS.discRadius - 22, 'FLICK — DON’T DRAG');
          this.pointerIntent = null;
          this.activePointerId = null;
        }
        return;
      }

      const dx = pointer.x - this.panStart.x;
      const dy = pointer.y - this.panStart.y;

      if (this.pointerIntent === 'tap-unit' && Math.hypot(dx, dy) > 14) {
        this.pointerIntent = 'pan';
        this.tapCandidateId = null;
        this.followTarget = null;
      }

      if (this.pointerIntent === 'pan') {
        const cam = this.cameras.main;
        const z = cam.zoom || 1;
        cam.scrollX = this.panStart.scrollX - dx / z;
        cam.scrollY = this.panStart.scrollY - dy / z;
        this._clampCamera();
        this._emitState(false);
      }
    });

    const handleUp = (pointer) => {
      if (pointer.id !== this.activePointerId) return;
      const intent = this.pointerIntent;
      this.pointerIntent = null;
      this.activePointerId = null;

      if (intent === 'tap-unit' && this.tapCandidateId) {
        const tapped = this.units.find((u) => u.id === this.tapCandidateId && u.alive);
        this.tapCandidateId = null;
        if (!tapped || this.turn.winner) return;
        if (tapped.team !== this.turn.activeTeam) {
          tabletopSfx.playFizzle();
          vibrateTick('light');
          const label = this.turn.activeTeam === 'green' ? 'GREEN TURN' : 'TAN TURN';
          this._showHint(tapped.x, tapped.y - PHYSICS.discRadius - 20, label);
          return;
        }
        this.selectedUnitId = tapped.id;
        this.actionMode = pickPreferredModeForUnit(tapped, this.actionMode);
        vibrateTick('light');
        this._spawnRing(tapped.x, tapped.y, PHYSICS.discRadius * 0.9, PHYSICS.discRadius * 1.45, 0xe5c67a, 0.7, 220);
        this._emitState(true);
        return;
      }

      if (intent !== 'flick-selected') return;

      const nowMs = pointer.event?.timeStamp || performance.now();
      const res = this.flick.end(pointer.id, pointer.x, pointer.y, nowMs);
      const unit = this.units.find((u) => u.id === res.targetId && u.alive);
      if (!unit) return;

      if (!res.ok) {
        if (res.reason === 'too_slow' || res.reason === 'not_straight') {
          tabletopSfx.playFizzle();
          vibrateTick('light');
          const msg = res.reason === 'not_straight' ? 'FLICK STRAIGHT' : 'FLICK FASTER';
          this._showHint(unit.x, unit.y - PHYSICS.discRadius - 22, msg);
        }
        return;
      }

      if (!canUnitAct(this.turn, unit, this.actionMode)) {
        tabletopSfx.playFizzle();
        vibrateTick('light');
        const msg = !unitHasAnyAction(unit)
          ? 'NO ACTIONS LEFT'
          : this.actionMode === 'move'
            ? 'ALREADY MOVED'
            : 'ALREADY SHOT';
        this._showHint(unit.x, unit.y - PHYSICS.discRadius - 22, msg);
        return;
      }

      spendUnitAction(unit, this.actionMode);
      this.pendingTurnCheck = true;

      if (this.actionMode === 'shoot') {
        this._executeShootFlick(unit, res);
      } else {
        this._executeMoveFlick(unit, res);
      }
    };

    this.input.on('pointerup', handleUp);
    this.input.on('pointerupoutside', handleUp);
  }

  _executeMoveFlick(unit, res) {
    const speed = Math.min(PHYSICS.maxLaunchSpeed, res.speed * PHYSICS.launchScale);
    unit.vx = res.dirX * speed;
    unit.vy = res.dirY * speed;
    unit.targetRot = res.angleRad + Math.PI / 2;
    this.followTarget = unit;

    // Distinct MOVE animation: brisk disc pop + felt dust puff
    this.tweens.add({
      targets: unit.sprite,
      scaleX: unit.sprite.scaleX * 1.1,
      scaleY: unit.sprite.scaleY * 1.1,
      duration: 85,
      yoyo: true,
      ease: 'Quad.Out',
    });

    tabletopSfx.playFlick(res.power);
    vibrateTick(res.power > 0.65 ? 'medium' : 'light');
    this._spawnRing(unit.x, unit.y, PHYSICS.discRadius * 0.85, PHYSICS.discRadius * 1.75, 0xeadab3, 0.55, 240);
    this._spawnBurst(unit.x - res.dirX * 26, unit.y - res.dirY * 26, 7, 0xd8c8a2, 95, 260);
    this._emitState(true);
  }

  _executeShootFlick(unit, res) {
    const aimAngle = res.angleRad;
    unit.rot = aimAngle + Math.PI / 2;
    unit.targetRot = unit.rot;

    // Distinct SHOOT animation: soldier stays planted with punchy recoil kick + muzzle flash
    const recoilDist = 11 + res.power * 5;
    unit.recoilX = -res.dirX * recoilDist;
    unit.recoilY = -res.dirY * recoilDist;

    const muzzleX = unit.x + res.dirX * (PHYSICS.discRadius * 0.92);
    const muzzleY = unit.y + res.dirY * (PHYSICS.discRadius * 0.92);

    const shooterTerrain = sampleTerrainAt(this.map, unit.x, unit.y);
    const { multiplier: rangeMult, highGround } = getShooterRangeMultiplier(this.map, unit.x, unit.y);

    // Muzzle flash ring + bright spark burst + gunpowder smoke
    this._spawnRing(muzzleX, muzzleY, 8, highGround ? 46 : 38, highGround ? 0xfff099 : 0xffd26a, 0.95, 160);
    this._spawnBurst(muzzleX, muzzleY, 10, 0xffe49c, 220, 210);
    this._spawnBurst(muzzleX, muzzleY, 5, 0xc9c2b4, 70, 380);
    if (highGround) {
      this._showHint(unit.x, unit.y - PHYSICS.discRadius - 22, 'HIGH GROUND +RANGE');
    }

    const shotSpeed =
      PHYSICS.shotMinSpeed + res.power * (PHYSICS.shotMaxSpeed - PHYSICS.shotMinSpeed);

    const shell = {
      ownerId: unit.id,
      team: unit.team,
      x: muzzleX,
      y: muzzleY,
      vx: res.dirX * shotSpeed,
      vy: res.dirY * shotSpeed,
      traveled: 0,
      maxRange: PHYSICS.shotMaxRange * rangeMult,
      originElevation: shooterTerrain.elevation || 0,
      leafTick: 0,
      bounces: 0,
      trail: [{ x: muzzleX, y: muzzleY }],
    };
    this.projectiles.push(shell);
    this.followTarget = shell;

    tabletopSfx.playShot(res.power);
    vibrateTick('heavy');
    this._emitState(true);
  }

  _showHint(x, y, label) {
    if (!this.hintText) return;
    const clampedX = Phaser.Math.Clamp(x, this.map.inner.x + 110, this.map.inner.right - 110);
    const clampedY = Phaser.Math.Clamp(y, this.map.inner.y + 40, this.map.inner.bottom - 40);
    this.hintText.setText(label).setPosition(clampedX, clampedY).setAlpha(0.96);
    if (this.hintTween) this.hintTween.stop();
    this.hintTween = this.tweens.add({
      targets: this.hintText,
      y: clampedY - 18,
      alpha: 0,
      duration: 720,
      ease: 'Cubic.Out',
    });
  }

  _spawnRing(x, y, startR, endR, color, alpha, durationMs) {
    this.rings.push({ x, y, startR, endR, color, alpha, age: 0, durationMs });
  }

  _spawnBurst(x, y, count, color, maxSpeed, durationMs) {
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const spd = (0.35 + Math.random() * 0.65) * maxSpeed;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        r: 2.5 + Math.random() * 3.5,
        color,
        age: 0,
        durationMs: durationMs * (0.7 + Math.random() * 0.45),
      });
    }
  }

  update(_time, deltaMs) {
    const dt = Math.min(0.033, deltaMs / 1000);
    this.pulseClock += dt;
    const stepDt = dt / PHYSICS.substeps;

    for (let s = 0; s < PHYSICS.substeps; s += 1) {
      this._stepUnits(stepDt);
      this._stepProjectiles(stepDt);
    }

    // Smooth recoil recovery, facing interpolation, and tree canopy transparency
    for (const u of this.units) {
      if (!u.alive) continue;
      u.recoilX *= Math.exp(-18 * dt);
      u.recoilY *= Math.exp(-18 * dt);
      if (Math.abs(u.recoilX) < 0.15) u.recoilX = 0;
      if (Math.abs(u.recoilY) < 0.15) u.recoilY = 0;

      const diff = Phaser.Math.Angle.Wrap(u.targetRot - u.rot);
      u.rot += diff * Math.min(1, dt * 16);
      this._syncUnitVisual(u);
    }

    // Soften tree canopy opacity when any unit is beneath it so soldiers stay visible
    for (const { cluster, sprite } of this.treeSprites) {
      let unitInside = false;
      for (const u of this.units) {
        if (u.alive && Math.hypot(u.x - cluster.x, u.y - cluster.y) < cluster.r + PHYSICS.discRadius * 0.5) {
          unitInside = true;
          break;
        }
      }
      const targetAlpha = unitInside ? 0.55 : 0.96;
      sprite.setAlpha(Phaser.Math.Linear(sprite.alpha, targetAlpha, Math.min(1, dt * 10)));
    }

    // Smooth camera follow while flicked unit or projectile is in motion
    if (this.followTarget) {
      const stillAlive =
        this.projectiles.includes(this.followTarget) ||
        (this.followTarget.alive && Math.hypot(this.followTarget.vx || 0, this.followTarget.vy || 0) > 20);
      if (stillAlive) {
        const cam = this.cameras.main;
        const targetScrollX = this.followTarget.x - cam.width * 0.5;
        const targetScrollY = this.followTarget.y - cam.height * 0.5;
        cam.scrollX = Phaser.Math.Linear(cam.scrollX, targetScrollX, Math.min(1, dt * 6.5));
        cam.scrollY = Phaser.Math.Linear(cam.scrollY, targetScrollY, Math.min(1, dt * 6.5));
        this._clampCamera();
      } else {
        this.followTarget = null;
      }
    }

    // Settle check: once discs and shells stop moving, advance selection or turn
    if (this.pendingTurnCheck && !this._isPhysicsActive()) {
      this.pendingTurnCheck = false;
      this._onActionSettled();
    }

    this._renderVfx(deltaMs);
    this._emitState(false);
  }

  _onActionSettled() {
    const winner = checkBattleWinner(this.units);
    if (winner) {
      this.turn.winner = winner;
      for (const u of this.units) {
        u.movesLeft = 0;
        u.shotsLeft = 0;
      }
      this.selectedUnitId = null;
      this._emitState(true);
      return;
    }

    if (!teamHasActionsRemaining(this.units, this.turn.activeTeam)) {
      if (!this.autoTurnTimer) {
        this.autoTurnTimer = this.time.delayedCall(450, () => {
          this.autoTurnTimer = null;
          this.endTurn(true);
        });
      }
      this._emitState(true);
      return;
    }

    const sel = this.units.find((u) => u.id === this.selectedUnitId && u.alive);
    if (sel && sel.team === this.turn.activeTeam && unitHasAnyAction(sel)) {
      this.actionMode = pickPreferredModeForUnit(sel, this.actionMode);
    } else {
      const next = findNextActionableUnit(this.units, this.turn.activeTeam);
      this.selectedUnitId = next ? next.id : null;
      this.actionMode = pickPreferredModeForUnit(next, 'move');
      if (next) {
        this.focusWorldPoint(next.x, next.y);
      }
    }
    this._emitState(true);
  }

  _stepUnits(dt) {
    const r = PHYSICS.discRadius;
    const { x: minX, y: minY, right: maxX, bottom: maxY } = this.map.inner;

    for (const u of this.units) {
      if (!u.alive) continue;
      const speed = Math.hypot(u.vx, u.vy);
      if (speed <= 0) continue;

      u.x += u.vx * dt;
      u.y += u.vy * dt;

      const terrain = sampleTerrainAt(this.map, u.x, u.y);

      // Terrain transition VFX & SFX
      if (terrain.type !== u.lastTerrain) {
        if (terrain.type === 'river' && speed > 90) {
          tabletopSfx.playSplash();
          this._spawnRing(u.x, u.y, r * 0.5, r * 1.45, 0x9bd2e8, 0.7, 320);
          this._spawnBurst(u.x, u.y, 7, 0xbbe6f7, 110, 300);
        } else if (terrain.type === 'trees' && speed > 90) {
          this._spawnBurst(u.x, u.y, 6, 0x5c7538, 95, 280);
        }
        u.lastTerrain = terrain.type;
      }

      // Apply hill slope push
      if (terrain.slopeX !== 0 || terrain.slopeY !== 0) {
        u.vx += terrain.slopeX * dt;
        u.vy += terrain.slopeY * dt;
      }

      // Terrain-scaled felt friction
      const nextRawSpeed = Math.hypot(u.vx, u.vy);
      const expFactor = Math.exp(-PHYSICS.feltDampingPerSec * terrain.dragMultiplier * dt);
      const nextSpeed = nextRawSpeed * expFactor - PHYSICS.coulombDrag * terrain.dragMultiplier * dt;
      if (nextSpeed <= PHYSICS.stopSpeed) {
        u.vx = 0;
        u.vy = 0;
      } else {
        const sc = nextSpeed / (nextRawSpeed || 1);
        u.vx *= sc;
        u.vy *= sc;
      }

      // Walnut tray outer border bounce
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

      // Stone barricade wall collisions
      for (const wall of this.map.walls) {
        const hit = resolveCircleWallCollision(u.x, u.y, u.vx, u.vy, r, wall, 0.72);
        if (hit.hit) {
          u.x = hit.x;
          u.y = hit.y;
          u.vx = hit.vx;
          u.vy = hit.vy;
          if (hit.impactSpeed > 75) {
            const intensity = Math.min(1, hit.impactSpeed / 1100);
            tabletopSfx.playPlasticClack(intensity);
            vibrateTick(intensity > 0.55 ? 'medium' : 'light');
            this._spawnBurst(hit.hitX, hit.hitY, 5, 0xd4d0c5, 110, 200);
          }
        }
      }
    }

    // Equal-mass circular war-disc collisions
    for (let i = 0; i < this.units.length; i += 1) {
      const a = this.units[i];
      if (!a.alive) continue;
      for (let j = i + 1; j < this.units.length; j += 1) {
        const b = this.units[j];
        if (!b.alive) continue;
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

        const impulse = -(1 + PHYSICS.discRestitution) * relNormal * 0.5;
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
          this._spawnRing(hitX, hitY, r * 0.25, r * (1.2 + intensity * 0.9), 0xfff3d1, 0.85, 250);
        }
      }
    }
  }

  _stepProjectiles(dt) {
    const { x: minX, y: minY, right: maxX, bottom: maxY } = this.map.inner;
    const shellRadius = 8;

    for (let i = this.projectiles.length - 1; i >= 0; i -= 1) {
      const p = this.projectiles[i];
      const stepDist = Math.hypot(p.vx, p.vy) * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      const { cost, inForest } = getShellRangeCostMultiplier(
        this.map,
        p.x,
        p.y,
        p.originElevation || 0,
      );
      p.traveled += stepDist * cost;

      if (inForest) {
        p.leafTick = (p.leafTick || 0) + dt;
        if (p.leafTick >= 0.035) {
          p.leafTick = 0;
          this._spawnBurst(p.x, p.y, 2, 0x5c7538, 85, 220);
        }
      }

      p.trail.push({ x: p.x, y: p.y });
      if (p.trail.length > 10) p.trail.shift();

      // Max range fizzle
      if (p.traveled >= (p.maxRange || PHYSICS.shotMaxRange)) {
        this._spawnBurst(p.x, p.y, 4, 0xd8c8a2, 60, 180);
        this.projectiles.splice(i, 1);
        continue;
      }

      // Outer walnut wall stop
      if (p.x < minX + shellRadius || p.x > maxX - shellRadius || p.y < minY + shellRadius || p.y > maxY - shellRadius) {
        tabletopSfx.playWoodBounce(0.6);
        this._spawnBurst(p.x, p.y, 6, 0xe8c47a, 140, 200);
        this.projectiles.splice(i, 1);
        continue;
      }

      // Stone wall ricochet (1 bounce) or stop
      let hitWall = false;
      for (const wall of this.map.walls) {
        const res = resolveCircleWallCollision(p.x, p.y, p.vx, p.vy, shellRadius, wall, 0.82);
        if (res.hit) {
          hitWall = true;
          tabletopSfx.playShellHit(true);
          vibrateTick('light');
          this._spawnRing(res.hitX, res.hitY, 4, 28, 0xffe49c, 0.85, 180);
          this._spawnBurst(res.hitX, res.hitY, 8, 0xfff0be, 220, 210);
          if (p.bounces < 1) {
            p.x = res.x;
            p.y = res.y;
            p.vx = res.vx;
            p.vy = res.vy;
            p.bounces += 1;
          } else {
            this.projectiles.splice(i, 1);
          }
          break;
        }
      }
      if (hitWall && !this.projectiles[i]) continue;

      // Unit impact
      let hitUnit = false;
      for (const u of this.units) {
        if (!u.alive || u.id === p.ownerId) continue;
        const d = Math.hypot(p.x - u.x, p.y - u.y);
        if (d <= PHYSICS.discRadius + shellRadius) {
          hitUnit = true;
          const spd = Math.hypot(p.vx, p.vy) || 1;
          const { multiplier: kbMult, inCover } = getTargetKnockbackMultiplier(this.map, u.x, u.y);
          u.vx += (p.vx / spd) * PHYSICS.shotKnockback * kbMult;
          u.vy += (p.vy / spd) * PHYSICS.shotKnockback * kbMult;
          u.hp = Math.max(0, u.hp - 1);

          tabletopSfx.playShellHit(false);
          vibrateTick('heavy');
          this._spawnRing(p.x, p.y, 10, PHYSICS.discRadius * 1.65, 0xff9f43, 0.95, 290);
          this._spawnBurst(p.x, p.y, 14, 0xffc86b, 260, 300);

          // Hit flash
          u.sprite.setTint(0xffb48a);
          this.time.delayedCall(120, () => {
            if (u.sprite) u.sprite.clearTint();
          });

          if (u.hp <= 0) {
            u.alive = false;
            this._showHint(u.x, u.y - PHYSICS.discRadius - 14, 'KNOCKED OUT!');
            this._spawnBurst(u.x, u.y, 18, u.team === 'green' ? 0x6b8247 : 0xcfa96e, 240, 420);
            if (this.selectedUnitId === u.id) {
              const nextAlive = this.units.find((other) => other.alive);
              this.selectedUnitId = nextAlive ? nextAlive.id : null;
            }
          } else {
            this._showHint(u.x, u.y - PHYSICS.discRadius - 14, inCover ? '-1 COVER' : '-1 HIT');
          }

          this.projectiles.splice(i, 1);
          this._emitState(true);
          break;
        }
      }
      if (hitUnit) continue;
    }
  }

  _renderVfx(deltaMs) {
    this.vfxLow.clear();
    this.vfxHigh.clear();

    // Selected unit ring: distinct visual language for MOVE (brass) vs SHOOT (crimson-amber reticle)
    const sel = this.units.find((u) => u.id === this.selectedUnitId && u.alive);
    if (sel) {
      const pulse = 0.5 + 0.5 * Math.sin(this.pulseClock * 5.2);
      const r = PHYSICS.discRadius + 7 + pulse * 4;
      if (this.actionMode === 'shoot') {
        this.vfxLow.lineStyle(3.5, 0xe8613a, 0.88);
        this.vfxLow.strokeCircle(sel.x, sel.y, r);
        // 4 subtle crosshair ticks around the selected disc
        for (let k = 0; k < 4; k += 1) {
          const ang = (k * Math.PI) / 2 + this.pulseClock * 0.4;
          const x0 = sel.x + Math.cos(ang) * (r - 6);
          const y0 = sel.y + Math.sin(ang) * (r - 6);
          const x1 = sel.x + Math.cos(ang) * (r + 9);
          const y1 = sel.y + Math.sin(ang) * (r + 9);
          this.vfxLow.lineBetween(x0, y0, x1, y1);
        }
      } else {
        this.vfxLow.lineStyle(3.5, 0xe5c67a, 0.85);
        this.vfxLow.strokeCircle(sel.x, sel.y, r);
      }
    }

    // Expanding kinetic rings
    for (let i = this.rings.length - 1; i >= 0; i -= 1) {
      const ring = this.rings[i];
      ring.age += deltaMs;
      if (ring.age >= ring.durationMs) {
        this.rings.splice(i, 1);
        continue;
      }
      const t = ring.age / ring.durationMs;
      const ease = 1 - (1 - t) * (1 - t);
      const radius = ring.startR + (ring.endR - ring.startR) * ease;
      const alpha = ring.alpha * (1 - t);
      this.vfxHigh.lineStyle(3.5 * (1 - t * 0.5), ring.color, alpha);
      this.vfxHigh.strokeCircle(ring.x, ring.y, radius);
    }

    // Short-lived tabletop particles (dust, water splashes, sparks, smoke)
    const dt = Math.min(0.033, deltaMs / 1000);
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const pt = this.particles[i];
      pt.age += deltaMs;
      if (pt.age >= pt.durationMs) {
        this.particles.splice(i, 1);
        continue;
      }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= Math.exp(-5 * dt);
      pt.vy *= Math.exp(-5 * dt);
      const alpha = 1 - pt.age / pt.durationMs;
      this.vfxHigh.fillStyle(pt.color, alpha * 0.9);
      this.vfxHigh.fillCircle(pt.x, pt.y, pt.r * (0.5 + 0.5 * alpha));
    }

    // Active ballistic shells + glowing brass tracer tails
    for (const p of this.projectiles) {
      if (p.trail.length >= 2) {
        for (let t = 1; t < p.trail.length; t += 1) {
          const frac = t / p.trail.length;
          this.vfxHigh.lineStyle(6 * frac, 0xffc65c, frac * 0.72);
          this.vfxHigh.lineBetween(p.trail[t - 1].x, p.trail[t - 1].y, p.trail[t].x, p.trail[t].y);
        }
      }
      this.vfxHigh.fillStyle(0xfff4cf, 1);
      this.vfxHigh.fillCircle(p.x, p.y, 7);
      this.vfxHigh.lineStyle(2, 0xd97828, 0.95);
      this.vfxHigh.strokeCircle(p.x, p.y, 7);
    }
  }

  _emitState(force) {
    if (!this.onStateChange) return;
    const now = performance.now();
    if (!force && now - this.lastEmitMs < 40) return;
    this.lastEmitMs = now;

    const cam = this.cameras.main;
    const wv = cam?.worldView;
    const sel = this.units.find((u) => u.id === this.selectedUnitId && u.alive);
    const terrain = sel ? sampleTerrainAt(this.map, sel.x, sel.y) : null;

    this.onStateChange({
      map: this.map,
      biomeLabel: this.map.biomeLabel || '',
      selectedUnitId: this.selectedUnitId,
      selectedTeam: sel?.team || null,
      selectedMovesLeft: sel?.movesLeft || 0,
      selectedShotsLeft: sel?.shotsLeft || 0,
      activeTeam: this.turn.activeTeam,
      turnNumber: this.turn.turnNumber,
      winner: this.turn.winner,
      turnBannerSeq: this.turnBannerSeq,
      resolving: this._isPhysicsActive(),
      mode: this.actionMode,
      terrainLabel: terrain?.label || '',
      camera: {
        scrollX: wv ? wv.x : (cam?.scrollX || 0),
        scrollY: wv ? wv.y : (cam?.scrollY || 0),
        width: wv ? wv.width : (cam?.width || 720),
        height: wv ? wv.height : (cam?.height || 1280),
      },
      units: this.units.map((u) => ({
        id: u.id,
        team: u.team,
        x: u.x,
        y: u.y,
        hp: u.hp,
        maxHp: u.maxHp,
        movesLeft: u.movesLeft,
        shotsLeft: u.shotsLeft,
        alive: u.alive,
      })),
      projectiles: this.projectiles.map((p) => ({ x: p.x, y: p.y })),
    });
  }
}
