import Phaser from 'phaser';
import { FlickTracker } from '../core/flick_input.js';
import {
  createDefaultBattleMap,
  generateBattleMap,
  sampleTerrainAt,
  getShooterRangeMultiplier,
  getShellRangeCostMultiplier,
  getShellAltitudeAtProgress,
  getTargetKnockbackMultiplier,
  doesObstacleBlockShot,
  damageTerrainObject,
  resolveCircleWallCollision,
  resolveCircleRiverCollision,
  UNIT_HEIGHTS,
  SHOT_TERRAIN_RULES,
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
import { chooseAiAction } from '../core/tactical_ai.js';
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
  shotMinSpeed: 1080,
  shotMaxSpeed: 1960,
  shotMaxRange: 980,
  shotKnockback: 740,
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
    this.shrapnel = [];
    this.blastStars = [];
    this.muzzleFlashes = [];
    this.aiFlickStreaks = [];
    this.scorchMarks = [];
    this.terrainObjects = [];
    this.wallSprites = [];
    this.bridgeSprites = [];
    this.treeSprites = [];
    this.hitstopMs = 0;

    this.selectedUnitId = 'green-1';
    this.actionMode = 'move'; // 'move' | 'shoot'
    this.turn = createTurnState('green');
    this.aiEnabled = true;
    this.aiTeam = 'tan';
    this.pendingTurnCheck = false;
    this.autoTurnTimer = null;
    this.aiActionTimer = null;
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
    this.scorchGfx = null;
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

    this.scorchGfx = this.add.graphics().setDepth(1.9);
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
    this.wallSprites = [];
    this.bridgeSprites = [];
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

    // Stone bridge over river (destructible)
    this.bridgeSprites = [];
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
      this.bridgeSprites.push({ obj: bridge, sprite: img, shadow });
    }

    // Solid gray stone barricade walls (short = blocks movement only; tall = blocks low shots too)
    this.wallSprites = [];
    for (const wall of this.map.walls) {
      const isTall = wall.kind === 'tall';
      const shadow = this.add.graphics().setDepth(3.6);
      shadow.fillStyle(0x16110b, isTall ? 0.58 : 0.36);
      shadow.save();
      shadow.translateCanvas(wall.x + (isTall ? 11 : 5), wall.y + (isTall ? 14 : 7));
      shadow.rotateCanvas(wall.angle);
      shadow.fillRect(-wall.w * 0.5, -wall.h * 0.5, wall.w, wall.h);
      shadow.restore();
      this.terrainObjects.push(shadow);

      const img = this.add
        .image(wall.x, wall.y, 'terrain-wall')
        .setDisplaySize(wall.w, wall.h * (isTall ? 1.28 : 1.12))
        .setRotation(wall.angle)
        .setDepth(isTall ? 4.4 : 4);
      if (isTall) {
        img.setTint(0xd0cbc0);
      }
      this.terrainObjects.push(img);
      this.wallSprites.push({ obj: wall, sprite: img, shadow });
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

      return { cluster, sprite, shadow };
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

      const hpGfx = this.add.graphics().setDepth(9.5);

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
        height: UNIT_HEIGHTS.infantry,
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
    } else {
      for (const list of [this.map.walls, this.map.trees, this.map.bridges]) {
        for (const obj of list || []) {
          if (typeof obj.maxHp === 'number') {
            obj.hp = obj.maxHp;
            obj.destroyed = false;
          }
        }
      }
      this._buildTerrainForCurrentMap();
    }

    this.projectiles = [];
    this.rings = [];
    this.particles = [];
    this.shrapnel = [];
    this.blastStars = [];
    this.muzzleFlashes = [];
    this.aiFlickStreaks = [];
    this.scorchMarks = [];
    if (this.scorchGfx) this.scorchGfx.clear();
    this.hitstopMs = 0;
    this.flick.cancel();
    this._cancelAiTimer();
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

  _isAiTurn() {
    return Boolean(this.aiEnabled && !this.turn.winner && this.turn.activeTeam === this.aiTeam);
  }

  _cancelAiTimer() {
    if (this.aiActionTimer) {
      this.aiActionTimer.remove(false);
      this.aiActionTimer = null;
    }
  }

  setAiEnabled(enabled) {
    const next = Boolean(enabled);
    if (this.aiEnabled === next) return;
    this.aiEnabled = next;
    this._cancelAiTimer();
    if (this._isAiTurn() && !this._isPhysicsActive()) {
      this._scheduleAiStep(450);
    }
    vibrateTick('light');
    this._emitState(true);
  }

  _scheduleAiStep(delayMs = 520) {
    this._cancelAiTimer();
    if (!this._isAiTurn()) return;

    this.aiActionTimer = this.time.delayedCall(delayMs, () => {
      this.aiActionTimer = null;
      if (!this._isAiTurn() || this._isPhysicsActive()) return;

      const plan = chooseAiAction(this.map, this.units, this.turn);
      if (plan.action === 'end_turn') {
        this.aiActionTimer = this.time.delayedCall(340, () => {
          this.aiActionTimer = null;
          if (this._isAiTurn()) this.endTurn(true);
        });
        return;
      }

      const unit = this.units.find((u) => u.id === plan.unitId && u.alive);
      if (!unit || !canUnitAct(this.turn, unit, plan.mode)) {
        this.endTurn(true);
        return;
      }

      // Highlight chosen Tan soldier briefly so the player sees the intent before the flick
      this.selectedUnitId = unit.id;
      this.actionMode = plan.mode;
      this.focusWorldPoint(unit.x, unit.y);
      this._spawnRing(
        unit.x,
        unit.y,
        PHYSICS.discRadius * 0.85,
        PHYSICS.discRadius * 1.55,
        plan.mode === 'shoot' ? 0xe8613a : 0xe5c67a,
        0.85,
        360,
      );
      this._emitState(true);

      this.aiActionTimer = this.time.delayedCall(430, () => {
        this.aiActionTimer = null;
        if (!this._isAiTurn() || !unit.alive || !canUnitAct(this.turn, unit, plan.mode)) return;
        spendUnitAction(unit, plan.mode);
        this.pendingTurnCheck = true;
        // Show the AI's simulated flick swipe across the disc so its physical gesture is readable
        this.aiFlickStreaks.push({
          x: unit.x,
          y: unit.y,
          dirX: plan.dirX,
          dirY: plan.dirY,
          len: 95 + (plan.power || 0.6) * 85,
          color: plan.mode === 'shoot' ? 0xff7b36 : 0xf0d285,
          age: 0,
          durationMs: 280,
        });
        if (plan.mode === 'shoot') {
          this._executeShootFlick(unit, plan);
        } else {
          this._executeMoveFlick(unit, plan);
        }
      });
    });
  }

  _isPhysicsActive() {
    if (this.projectiles.length > 0) return true;
    return this.units.some((u) => u.alive && Math.hypot(u.vx, u.vy) > 12);
  }

  endTurn(auto = false) {
    if (this.turn.winner) return;
    if (!auto && (this._isPhysicsActive() || this._isAiTurn())) return;
    this._cancelAiTimer();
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

    if (this._isAiTurn()) {
      this._scheduleAiStep(720);
    }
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
      const isSelected = u.id === this.selectedUnitId;
      const badgeY = vy - PHYSICS.discRadius - 20;
      const pillW = 62;
      const pillH = 26;

      // Walnut-and-brass miniature action tray above each active soldier
      u.hpGfx.fillStyle(0x241811, 0.92);
      u.hpGfx.fillRoundedRect(vx - pillW * 0.5, badgeY - pillH * 0.5, pillW, pillH, 13);
      u.hpGfx.lineStyle(isSelected ? 2.2 : 1.5, isSelected ? 0xf6d88c : 0x9c7938, isSelected ? 1 : 0.85);
      u.hpGfx.strokeRoundedRect(vx - pillW * 0.5, badgeY - pillH * 0.5, pillW, pillH, 13);

      // Left token: MOVE (forward arrow)
      const moveX = vx - 14;
      const moveReady = u.movesLeft > 0;
      const moveActive = isSelected && moveReady && this.actionMode === 'move';
      u.hpGfx.fillStyle(moveReady ? 0x7ba145 : 0x1b120d, moveReady ? 0.98 : 0.85);
      u.hpGfx.fillCircle(moveX, badgeY, 9.5);
      u.hpGfx.lineStyle(moveActive ? 2.4 : 1.3, moveActive ? 0xfff3c4 : moveReady ? 0xe5c67a : 0x523c2a, 0.95);
      u.hpGfx.strokeCircle(moveX, badgeY, 9.5);

      // Crisp upward chevron / arrow glyph for MOVE
      u.hpGfx.lineStyle(2.2, moveReady ? 0xfff8e6 : 0x6b5642, moveReady ? 1 : 0.5);
      u.hpGfx.beginPath();
      u.hpGfx.moveTo(moveX, badgeY - 4.8);
      u.hpGfx.lineTo(moveX, badgeY + 4.8);
      u.hpGfx.moveTo(moveX - 4.2, badgeY - 0.6);
      u.hpGfx.lineTo(moveX, badgeY - 4.8);
      u.hpGfx.lineTo(moveX + 4.2, badgeY - 0.6);
      u.hpGfx.strokePath();

      // Right token: SHOOT (crosshair)
      const shootX = vx + 14;
      const shootReady = u.shotsLeft > 0;
      const shootActive = isSelected && shootReady && this.actionMode === 'shoot';
      u.hpGfx.fillStyle(shootReady ? 0xd9532f : 0x1b120d, shootReady ? 0.98 : 0.85);
      u.hpGfx.fillCircle(shootX, badgeY, 9.5);
      u.hpGfx.lineStyle(shootActive ? 2.4 : 1.3, shootActive ? 0xfff3c4 : shootReady ? 0xf6c27b : 0x523c2a, 0.95);
      u.hpGfx.strokeCircle(shootX, badgeY, 9.5);

      // Crisp crosshair reticle glyph for SHOOT
      const shootGlyphColor = shootReady ? 0xfff8e6 : 0x6b5642;
      const shootGlyphAlpha = shootReady ? 1 : 0.5;
      u.hpGfx.lineStyle(1.7, shootGlyphColor, shootGlyphAlpha);
      u.hpGfx.strokeCircle(shootX, badgeY, 3.8);
      u.hpGfx.beginPath();
      u.hpGfx.moveTo(shootX - 6.2, badgeY);
      u.hpGfx.lineTo(shootX - 2.4, badgeY);
      u.hpGfx.moveTo(shootX + 2.4, badgeY);
      u.hpGfx.lineTo(shootX + 6.2, badgeY);
      u.hpGfx.moveTo(shootX, badgeY - 6.2);
      u.hpGfx.lineTo(shootX, badgeY - 2.4);
      u.hpGfx.moveTo(shootX, badgeY + 2.4);
      u.hpGfx.lineTo(shootX, badgeY + 6.2);
      u.hpGfx.strokePath();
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
        !this._isAiTurn() &&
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
        if (!tapped || this.turn.winner || this._isAiTurn()) return;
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

    // Brutal SHOOT animation: violent recoil kick + muzzle flash illumination + punchy camera kick
    const recoilDist = 22 + res.power * 10;
    unit.recoilX = -res.dirX * recoilDist;
    unit.recoilY = -res.dirY * recoilDist;
    unit.sprite.setTint(0xfff1c9);
    this.time.delayedCall(75, () => {
      if (unit.sprite && unit.alive) unit.sprite.clearTint();
    });
    this.cameras.main?.shake(155, 0.0075 + res.power * 0.0035);

    const muzzleX = unit.x + res.dirX * (PHYSICS.discRadius * 0.96);
    const muzzleY = unit.y + res.dirY * (PHYSICS.discRadius * 0.96);

    const {
      multiplier: rangeMult,
      highGround,
      groundElevation,
      shotAltitude,
    } = getShooterRangeMultiplier(this.map, unit.x, unit.y, unit.height ?? UNIT_HEIGHTS.infantry);

    // Jagged white-hot directional muzzle blast cone + violent sparks + heavy black gunsmoke
    this.muzzleFlashes.push({
      x: muzzleX,
      y: muzzleY,
      angle: aimAngle,
      length: (highGround ? 96 : 82) + res.power * 24,
      width: 34 + res.power * 10,
      age: 0,
      durationMs: 95,
    });
    this._spawnRing(muzzleX, muzzleY, 6, highGround ? 64 : 52, 0xfff6c4, 1.0, 140);
    this._spawnRing(muzzleX, muzzleY, 14, highGround ? 92 : 76, 0xff4e17, 0.9, 230);
    this._spawnShrapnel(muzzleX, muzzleY, res.dirX, res.dirY, 11, 0xffe07d, 580, 190, 0.44);
    this._spawnDirectionalBurst(muzzleX, muzzleY, res.dirX, res.dirY, 14, 0xff621a, 420, 230, 0.52);
    this._spawnDirectionalBurst(muzzleX, muzzleY, res.dirX, res.dirY, 12, 0x26211c, 190, 640, 0.68);
    // Spinning brass casing ejecting hard to the right
    this.particles.push({
      x: unit.x + res.dirX * 14,
      y: unit.y + res.dirY * 14,
      vx: -res.dirY * 240 + (Math.random() - 0.5) * 70,
      vy: res.dirX * 240 + (Math.random() - 0.5) * 70,
      r: 3.6,
      color: 0xf7d165,
      age: 0,
      durationMs: 420,
    });

    if (highGround) {
      const pct = Math.round((rangeMult - 1) * 100);
      this._showHint(unit.x, unit.y - PHYSICS.discRadius - 26, `HIGH GROUND +${pct}% RANGE`);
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
      originElevation: groundElevation,
      shotAltitude,
      currentAltitude: shotAltitude,
      hitTreeIds: new Set(),
      leafTick: 0,
      smokeTick: 0,
      bounces: 0,
      trail: [{ x: muzzleX, y: muzzleY }],
    };
    this.projectiles.push(shell);
    this.followTarget = shell;

    tabletopSfx.playShot(res.power);
    vibrateTick('heavy');
    this._emitState(true);
  }

  _spawnShrapnel(x, y, dirX, dirY, count, color, maxSpeed, durationMs, spreadRad = Math.PI) {
    const baseAngle = Math.atan2(dirY, dirX);
    for (let i = 0; i < count; i += 1) {
      const a = baseAngle + (Math.random() - 0.5) * 2 * spreadRad;
      const spd = (0.45 + Math.random() * 0.65) * maxSpeed;
      this.shrapnel.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        len: 14 + Math.random() * 20,
        width: 2.2 + Math.random() * 2.2,
        color,
        age: 0,
        durationMs: durationMs * (0.65 + Math.random() * 0.5),
      });
    }
  }

  _addScorchMark(x, y, radius = 26) {
    if (!this.scorchGfx) return;
    this.scorchMarks.push({ x, y, r: radius });
    if (this.scorchMarks.length > 65) {
      this.scorchMarks.shift();
      this.scorchGfx.clear();
      for (const m of this.scorchMarks) this._drawScorchMark(m.x, m.y, m.r);
      return;
    }
    this._drawScorchMark(x, y, radius);
  }

  _drawScorchMark(x, y, r) {
    // Charred soot halo + dark crater core on the felt
    this.scorchGfx.fillStyle(0x140e0a, 0.36);
    this.scorchGfx.fillCircle(x, y, r * 1.35);
    this.scorchGfx.fillStyle(0x0b0705, 0.52);
    this.scorchGfx.fillCircle(x, y, r * 0.72);
    this.scorchGfx.lineStyle(2, 0x2e1f14, 0.45);
    this.scorchGfx.strokeCircle(x, y, r * 0.95);
  }

  _spawnDirectionalBurst(x, y, dirX, dirY, count, color, maxSpeed, durationMs, spreadRad = 0.55) {
    const baseAngle = Math.atan2(dirY, dirX);
    for (let i = 0; i < count; i += 1) {
      const a = baseAngle + (Math.random() - 0.5) * 2 * spreadRad;
      const spd = (0.35 + Math.random() * 0.65) * maxSpeed;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        r: 2.8 + Math.random() * 4.5,
        color,
        age: 0,
        durationMs: durationMs * (0.65 + Math.random() * 0.45),
      });
    }
  }

  _spawnExplosion(x, y, scale = 1.0, primaryColor = 0xff4e17, scorch = true) {
    if (scorch) {
      this._addScorchMark(x, y, 22 * scale);
    }
    // Jagged white-hot + crimson detonation star
    this.blastStars.push({
      x,
      y,
      radius: 44 * scale,
      spikes: 9 + Math.floor(Math.random() * 4),
      rot: Math.random() * Math.PI * 2,
      color: primaryColor,
      age: 0,
      durationMs: 165 * Math.max(0.8, scale * 0.85),
    });
    // Shockwave rings (white flash + fiery blast + dark pressure wave)
    this._spawnRing(x, y, 8 * scale, 64 * scale, 0xfff7d1, 1.0, 175);
    this._spawnRing(x, y, 16 * scale, 108 * scale, primaryColor, 0.95, 310);
    this._spawnRing(x, y, 22 * scale, 134 * scale, 0x1e1612, 0.65, 380);
    // Razor shrapnel streaks + hot embers + thick black billowing battle smoke
    this._spawnShrapnel(x, y, 1, 0, Math.round(14 * scale), 0xffe48a, 540 * scale, 260, Math.PI);
    this._spawnShrapnel(x, y, 1, 0, Math.round(10 * scale), primaryColor, 420 * scale, 300, Math.PI);
    this._spawnBurst(x, y, Math.round(16 * scale), 0xffae38, 340 * scale, 310);
    this._spawnBurst(x, y, Math.round(16 * scale), 0x211b17, 175 * scale, 760);
  }

  _damageTerrain(obj, amount, hitX, hitY, kindLabel = null) {
    const res = damageTerrainObject(obj, amount);
    if (!res.damaged) return res;

    const entry =
      this.wallSprites.find((w) => w.obj === obj) ||
      this.bridgeSprites.find((b) => b.obj === obj) ||
      this.treeSprites.find((t) => t.cluster === obj);

    if (entry?.sprite && !res.destroyed) {
      const baseTint = obj.kind === 'tall' ? 0xd0cbc0 : 0xffffff;
      entry.sprite.setTint(0xff9a66);
      this.time.delayedCall(110, () => {
        if (!entry.sprite || obj.destroyed) return;
        if (baseTint === 0xffffff) entry.sprite.clearTint();
        else entry.sprite.setTint(baseTint);
      });
    }

    if (res.destroyed) {
      if (entry?.sprite) entry.sprite.setVisible(false);
      if (entry?.shadow) entry.shadow.setVisible(false);
      const isBridge = Boolean(this.bridgeSprites.find((b) => b.obj === obj));
      const debrisColor = obj.r ? 0x5c7538 : 0xb8b2a4;
      this._spawnExplosion(obj.x, obj.y, 1.4, 0xff4514);
      this._spawnBurst(obj.x, obj.y, 26, debrisColor, 360, 560);
      tabletopSfx.playTerrainDestroy();
      this.cameras.main?.shake(280, 0.02);
      this.cameras.main?.flash(65, 255, 210, 150, false);
      this.hitstopMs = Math.max(this.hitstopMs, 75);
      vibrateTick('heavy');
      // If a bridge collapsed under a unit, throw it back onto the nearest bank
      if (isBridge) {
        for (const u of this.units) {
          if (!u.alive) continue;
          const pushed = resolveCircleRiverCollision(u.x, u.y, u.vx, u.vy, PHYSICS.discRadius, this.map, 0.45);
          if (pushed.hit) {
            u.x = pushed.x;
            u.y = pushed.y;
            u.vx = pushed.vx;
            u.vy = pushed.vy;
            tabletopSfx.playSplash();
            this._spawnBurst(u.x, u.y, 10, 0xbbe6f7, 160, 320);
          }
        }
      }
      const label =
        kindLabel ||
        (obj.r ? 'FOREST CLEARED!' : isBridge ? 'BRIDGE COLLAPSED!' : 'WALL BREACHED!');
      this._showHint(hitX ?? obj.x, (hitY ?? obj.y) - 24, label);
      this._emitState(true);
    }
    return res;
  }

  _applyBlastSplash(x, y, radius = SHOT_TERRAIN_RULES.blastSplashRadius, skipObj = null) {
    for (const wall of this.map.walls || []) {
      if (wall.destroyed || wall === skipObj) continue;
      const hit = resolveCircleWallCollision(x, y, 0, 0, radius, wall, 0.5);
      if (hit.hit) {
        this._damageTerrain(wall, 1, hit.hitX, hit.hitY, 'WALL BREACHED!');
      }
    }
    for (const cluster of this.map.trees || []) {
      if (cluster.destroyed || cluster === skipObj) continue;
      if (Math.hypot(x - cluster.x, y - cluster.y) <= cluster.r + radius * 0.6) {
        this._damageTerrain(cluster, 1, cluster.x, cluster.y, 'FOREST CLEARED!');
      }
    }
    for (const bridge of this.map.bridges || []) {
      if (bridge.destroyed || bridge === skipObj) continue;
      const hit = resolveCircleWallCollision(x, y, 0, 0, radius * 0.75, bridge, 0.5);
      if (hit.hit) {
        this._damageTerrain(bridge, 1, hit.hitX, hit.hitY, 'BRIDGE COLLAPSED!');
      }
    }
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

    if (this.hitstopMs > 0) {
      this.hitstopMs = Math.max(0, this.hitstopMs - deltaMs);
      this._renderVfx(deltaMs * 0.35);
      return;
    }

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
      if (cluster.destroyed) continue;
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

    if (this._isAiTurn()) {
      this._scheduleAiStep(460);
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

      // Impassable river bank collision (only intact stone bridges allow crossing)
      const riverHit = resolveCircleRiverCollision(u.x, u.y, u.vx, u.vy, r, this.map, 0.45);
      if (riverHit.hit) {
        u.x = riverHit.x;
        u.y = riverHit.y;
        u.vx = riverHit.vx;
        u.vy = riverHit.vy;
        if (riverHit.impactSpeed > 70) {
          tabletopSfx.playSplash();
          vibrateTick('light');
          this._spawnRing(riverHit.hitX, riverHit.hitY, r * 0.35, r * 1.3, 0x9bd2e8, 0.78, 280);
          this._spawnBurst(riverHit.hitX, riverHit.hitY, 9, 0xbbe6f7, 150, 300);
        }
      }

      // Stone barricade wall collisions (both short and tall walls block movement; heavy rams chip HP)
      for (const wall of this.map.walls) {
        if (wall.destroyed) continue;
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
            if (hit.impactSpeed > 640) {
              this._damageTerrain(wall, 1, hit.hitX, hit.hitY, 'WALL BREACHED!');
            }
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

      const maxRange = p.maxRange || PHYSICS.shotMaxRange;
      const currentAlt = getShellAltitudeAtProgress(
        p.shotAltitude ?? UNIT_HEIGHTS.infantry,
        p.traveled,
        maxRange,
      );
      p.currentAltitude = currentAlt;

      const { cost, inForest, blockedByHill, terrainObject } = getShellRangeCostMultiplier(
        this.map,
        p.x,
        p.y,
        p.originElevation || 0,
        currentAlt,
      );

      // Higher hill ridge blocks low-altitude shots with a brutal dirt/turf detonation
      if (blockedByHill) {
        tabletopSfx.playShellHit(true);
        vibrateTick('heavy');
        this.cameras.main?.shake(180, 0.011);
        this._spawnExplosion(p.x, p.y, 1.0, 0xe86b1a);
        this._spawnBurst(p.x, p.y, 16, 0x6b5a3a, 270, 380);
        this._showHint(p.x, p.y - 24, 'BLOCKED BY HILL');
        this._applyBlastSplash(p.x, p.y);
        this.projectiles.splice(i, 1);
        continue;
      }

      p.traveled += stepDist * cost;

      // Shed gritty black smoke & burning embers in flight
      p.smokeTick = (p.smokeTick || 0) + dt;
      if (p.smokeTick >= 0.018) {
        p.smokeTick = 0;
        this.particles.push({
          x: p.x + (Math.random() - 0.5) * 6,
          y: p.y + (Math.random() - 0.5) * 6,
          vx: (Math.random() - 0.5) * 45,
          vy: (Math.random() - 0.5) * 45,
          r: 3.5 + Math.random() * 3.5,
          color: Math.random() < 0.3 ? 0xff9b3d : 0x2a231e,
          age: 0,
          durationMs: 260 + Math.random() * 160,
        });
      }

      // Low-altitude shells tear through tree canopies, spraying leaves and chipping tree HP
      if (inForest) {
        p.leafTick = (p.leafTick || 0) + dt;
        if (p.leafTick >= 0.032) {
          p.leafTick = 0;
          this._spawnBurst(p.x, p.y, 5, 0x5c7538, 160, 290);
        }
        if (terrainObject && p.hitTreeIds && !p.hitTreeIds.has(terrainObject.id)) {
          p.hitTreeIds.add(terrainObject.id);
          this._damageTerrain(terrainObject, 1, p.x, p.y, 'FOREST CLEARED!');
        }
      }

      p.trail.push({ x: p.x, y: p.y });
      if (p.trail.length > 16) p.trail.shift();

      // Max range ground detonation
      if (p.traveled >= maxRange) {
        tabletopSfx.playShellHit(true);
        this._spawnExplosion(p.x, p.y, 0.78, 0xff621a);
        this._applyBlastSplash(p.x, p.y, SHOT_TERRAIN_RULES.blastSplashRadius * 0.75);
        this.projectiles.splice(i, 1);
        continue;
      }

      // Outer walnut wall stop
      if (p.x < minX + shellRadius || p.x > maxX - shellRadius || p.y < minY + shellRadius || p.y > maxY - shellRadius) {
        tabletopSfx.playWoodBounce(0.85);
        this._spawnExplosion(p.x, p.y, 0.75, 0xff8c2b, false);
        this.projectiles.splice(i, 1);
        continue;
      }

      // Stone wall altitude check using distance-dropping altitude:
      // Short walls (0.75) clear when close (alt > 0.75), but block distant shots once altitude drops!
      let hitWall = false;
      for (const wall of this.map.walls) {
        if (wall.destroyed) continue;
        const wallTop = Math.max(0, sampleTerrainAt(this.map, wall.x, wall.y).elevation) + (wall.height ?? 0.75);
        if (!doesObstacleBlockShot(currentAlt, wallTop)) continue;

        const res = resolveCircleWallCollision(p.x, p.y, p.vx, p.vy, shellRadius, wall, 0.82);
        if (res.hit) {
          hitWall = true;
          tabletopSfx.playShellHit(true);
          vibrateTick('heavy');
          this.cameras.main?.shake(165, 0.01);
          this._spawnExplosion(res.hitX, res.hitY, 0.95, 0xff6e1f);
          this._spawnBurst(res.hitX, res.hitY, 16, 0xc8c2b4, 290, 310);
          const dmgRes = this._damageTerrain(wall, 1, res.hitX, res.hitY, 'WALL BREACHED!');
          if (!dmgRes.destroyed && p.bounces < 1) {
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

      // Unit impact (brutal explosion + screen flash + heavy hitstop + violent camera shake)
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
          const ko = u.hp <= 0;
          this._spawnExplosion(p.x, p.y, ko ? 1.65 : 1.22, ko ? 0xff2a0a : 0xff5114);
          this.cameras.main?.shake(ko ? 320 : 220, ko ? 0.024 : 0.015);
          this.cameras.main?.flash(ko ? 85 : 50, 255, ko ? 175 : 220, ko ? 110 : 165, false);
          this.hitstopMs = Math.max(this.hitstopMs, ko ? 90 : 58);
          this._applyBlastSplash(p.x, p.y);

          // Scorching hit flash
          u.sprite.setTint(0xff6b42);
          this.time.delayedCall(170, () => {
            if (u.sprite) u.sprite.clearTint();
          });

          if (ko) {
            u.alive = false;
            this._showHint(u.x, u.y - PHYSICS.discRadius - 18, 'OBLITERATED!');
            this._spawnBurst(u.x, u.y, 32, u.team === 'green' ? 0x6b8247 : 0xcfa96e, 410, 580);
            this._spawnShrapnel(u.x, u.y, 1, 0, 14, u.team === 'green' ? 0x8ea85c : 0xe8c47a, 460, 420, Math.PI);
            if (this.selectedUnitId === u.id) {
              const nextAlive = this.units.find((other) => other.alive);
              this.selectedUnitId = nextAlive ? nextAlive.id : null;
            }
          } else {
            this._showHint(u.x, u.y - PHYSICS.discRadius - 18, inCover ? '-1 COVER' : '-1 DIRECT HIT!');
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

    // AI simulated flick gesture streaks
    for (let i = this.aiFlickStreaks.length - 1; i >= 0; i -= 1) {
      const s = this.aiFlickStreaks[i];
      s.age += deltaMs;
      if (s.age >= s.durationMs) {
        this.aiFlickStreaks.splice(i, 1);
        continue;
      }
      const t = s.age / s.durationMs;
      const alpha = (1 - t) * 0.85;
      const tailX = s.x - s.dirX * (s.len * 0.35);
      const tailY = s.y - s.dirY * (s.len * 0.35);
      const headX = s.x + s.dirX * (s.len * (0.35 + 0.65 * t));
      const headY = s.y + s.dirY * (s.len * (0.35 + 0.65 * t));
      this.vfxHigh.lineStyle(7 * (1 - t * 0.5), s.color, alpha);
      this.vfxHigh.lineBetween(tailX, tailY, headX, headY);
      this.vfxHigh.fillStyle(0xfff5d1, alpha);
      this.vfxHigh.fillCircle(headX, headY, 6 * (1 - t * 0.4));
    }

    // Jagged white-hot directional muzzle blast cones
    for (let i = this.muzzleFlashes.length - 1; i >= 0; i -= 1) {
      const mf = this.muzzleFlashes[i];
      mf.age += deltaMs;
      if (mf.age >= mf.durationMs) {
        this.muzzleFlashes.splice(i, 1);
        continue;
      }
      const t = mf.age / mf.durationMs;
      const alpha = 1 - t;
      const scale = 0.75 + 0.35 * (1 - t);
      const cos = Math.cos(mf.angle);
      const sin = Math.sin(mf.angle);
      const px = -sin;
      const py = cos;
      const len = mf.length * scale;
      const wid = mf.width * scale;

      // Outer crimson/orange jagged blast cone
      this.vfxHigh.fillStyle(0xff4e14, alpha * 0.92);
      this.vfxHigh.beginPath();
      this.vfxHigh.moveTo(mf.x, mf.y);
      this.vfxHigh.lineTo(mf.x + cos * (len * 0.45) + px * wid, mf.y + sin * (len * 0.45) + py * wid);
      this.vfxHigh.lineTo(mf.x + cos * (len * 0.32) + px * (wid * 0.35), mf.y + sin * (len * 0.32) + py * (wid * 0.35));
      this.vfxHigh.lineTo(mf.x + cos * len, mf.y + sin * len);
      this.vfxHigh.lineTo(mf.x + cos * (len * 0.32) - px * (wid * 0.35), mf.y + sin * (len * 0.32) - py * (wid * 0.35));
      this.vfxHigh.lineTo(mf.x + cos * (len * 0.45) - px * wid, mf.y + sin * (len * 0.45) - py * wid);
      this.vfxHigh.closePath();
      this.vfxHigh.fillPath();

      // Blinding white-gold inner core spike
      this.vfxHigh.fillStyle(0xfffbe0, alpha);
      this.vfxHigh.beginPath();
      this.vfxHigh.moveTo(mf.x, mf.y);
      this.vfxHigh.lineTo(mf.x + cos * (len * 0.3) + px * (wid * 0.42), mf.y + sin * (len * 0.3) + py * (wid * 0.42));
      this.vfxHigh.lineTo(mf.x + cos * (len * 0.68), mf.y + sin * (len * 0.68));
      this.vfxHigh.lineTo(mf.x + cos * (len * 0.3) - px * (wid * 0.42), mf.y + sin * (len * 0.3) - py * (wid * 0.42));
      this.vfxHigh.closePath();
      this.vfxHigh.fillPath();
    }

    // Jagged detonation blast stars
    for (let i = this.blastStars.length - 1; i >= 0; i -= 1) {
      const bs = this.blastStars[i];
      bs.age += deltaMs;
      if (bs.age >= bs.durationMs) {
        this.blastStars.splice(i, 1);
        continue;
      }
      const t = bs.age / bs.durationMs;
      const alpha = 1 - t;
      const outerR = bs.radius * (0.55 + 0.75 * t);
      const innerR = outerR * 0.38;

      this.vfxHigh.fillStyle(bs.color, alpha * 0.94);
      this.vfxHigh.beginPath();
      for (let k = 0; k < bs.spikes * 2; k += 1) {
        const ang = bs.rot + (k * Math.PI) / bs.spikes;
        const rad = k % 2 === 0 ? outerR : innerR;
        const vx = bs.x + Math.cos(ang) * rad;
        const vy = bs.y + Math.sin(ang) * rad;
        if (k === 0) this.vfxHigh.moveTo(vx, vy);
        else this.vfxHigh.lineTo(vx, vy);
      }
      this.vfxHigh.closePath();
      this.vfxHigh.fillPath();

      this.vfxHigh.fillStyle(0xfffbe0, alpha);
      this.vfxHigh.fillCircle(bs.x, bs.y, innerR * 0.8);
    }

    // High-velocity glowing shrapnel streaks
    for (let i = this.shrapnel.length - 1; i >= 0; i -= 1) {
      const sh = this.shrapnel[i];
      sh.age += deltaMs;
      if (sh.age >= sh.durationMs) {
        this.shrapnel.splice(i, 1);
        continue;
      }
      sh.x += sh.vx * dt;
      sh.y += sh.vy * dt;
      sh.vx *= Math.exp(-3.8 * dt);
      sh.vy *= Math.exp(-3.8 * dt);
      const alpha = 1 - sh.age / sh.durationMs;
      const spd = Math.hypot(sh.vx, sh.vy) || 1;
      const tx = sh.x - (sh.vx / spd) * sh.len * alpha;
      const ty = sh.y - (sh.vy / spd) * sh.len * alpha;
      this.vfxHigh.lineStyle(sh.width, sh.color, alpha);
      this.vfxHigh.lineBetween(tx, ty, sh.x, sh.y);
    }

    // Damaged destructible terrain health bars (only shown once damaged to keep board clean)
    const drawTerrainHpBar = (x, y, hp, maxHp) => {
      if (hp >= maxHp || hp <= 0) return;
      const bw = 54;
      const bh = 7;
      const bx = x - bw * 0.5;
      const by = y;
      this.vfxHigh.fillStyle(0x241811, 0.88);
      this.vfxHigh.fillRoundedRect(bx - 2, by - 2, bw + 4, bh + 4, 4);
      this.vfxHigh.lineStyle(1, 0xe5c67a, 0.7);
      this.vfxHigh.strokeRoundedRect(bx - 2, by - 2, bw + 4, bh + 4, 4);
      const frac = Math.max(0, hp / maxHp);
      this.vfxHigh.fillStyle(frac > 0.45 ? 0xe5a23c : 0xd94b2b, 0.96);
      this.vfxHigh.fillRoundedRect(bx, by, bw * frac, bh, 3);
    };

    for (const w of this.map.walls || []) {
      if (!w.destroyed && w.hp < w.maxHp) drawTerrainHpBar(w.x, w.y - w.h * 0.5 - 16, w.hp, w.maxHp);
    }
    for (const t of this.map.trees || []) {
      if (!t.destroyed && t.hp < t.maxHp) drawTerrainHpBar(t.x, t.y - t.r - 12, t.hp, t.maxHp);
    }
    for (const b of this.map.bridges || []) {
      if (!b.destroyed && b.hp < b.maxHp) drawTerrainHpBar(b.x, b.y - 12, b.hp, b.maxHp);
    }

    // Active ballistic shells + altitude shadow + brutal blazing tracer tails
    for (const p of this.projectiles) {
      // Ground shadow converges toward shell as altitude drops over distance
      const alt = Math.max(0, p.currentAltitude ?? 0);
      const shadowOffset = 4 + alt * 11;
      this.vfxLow.fillStyle(0x120c08, 0.35);
      this.vfxLow.fillEllipse(p.x + shadowOffset * 0.55, p.y + shadowOffset, 15, 10);

      if (p.trail.length >= 2) {
        for (let t = 1; t < p.trail.length; t += 1) {
          const frac = t / p.trail.length;
          this.vfxHigh.lineStyle(18 * frac, 0xff3b0a, frac * 0.45);
          this.vfxHigh.lineBetween(p.trail[t - 1].x, p.trail[t - 1].y, p.trail[t].x, p.trail[t].y);
          this.vfxHigh.lineStyle(8.5 * frac, 0xffe896, frac * 0.94);
          this.vfxHigh.lineBetween(p.trail[t - 1].x, p.trail[t - 1].y, p.trail[t].x, p.trail[t].y);
        }
      }
      const altScale = 1 + Math.min(0.45, alt * 0.14);
      this.vfxHigh.fillStyle(0xff4a12, 0.52);
      this.vfxHigh.fillCircle(p.x, p.y, 16 * altScale);
      this.vfxHigh.fillStyle(0xfffbe6, 1);
      this.vfxHigh.fillCircle(p.x, p.y, 9 * altScale);
      this.vfxHigh.lineStyle(2.8, 0xff621a, 1);
      this.vfxHigh.strokeCircle(p.x, p.y, 9.5 * altScale);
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
      aiEnabled: this.aiEnabled,
      isAiTurn: this._isAiTurn(),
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
