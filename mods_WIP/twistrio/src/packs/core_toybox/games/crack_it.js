// Made in Cato Microgame #2 — CRACK IT!
// Style #1 Tactile Papercraft Bank Safe:
// Fatty (back view) stands on the heist room floor gripping the combination dial.
// Twist to crack 1–3 locks (alternating CW/CCW at higher levels), then watch the
// armored safe door swing open on its brass hinges to reveal a hidden papercraft snack!

import { PAPER_PALETTE, drawRadialProgressArc } from '../../../core/paper_kit.js';
import { createHoldZone } from '../../../core/microgame_helpers.js';
import fattyBackUrl from '../../../assets/sprites/fatty_back.png';
import treatPizzaUrl from '../../../assets/sprites/treat_pizza.png';
import treatBurgerUrl from '../../../assets/sprites/treat_burger.png';
import treatCakeUrl from '../../../assets/sprites/treat_cake.png';
import safeBodyUrl from '../../../assets/sprites/ci_safe_body.png';
import safeDoorUrl from '../../../assets/sprites/ci_safe_door.png';
import safeDialUrl from '../../../assets/sprites/ci_safe_dial.png';
import targetNotchUrl from '../../../assets/sprites/ci_target_notch.png';
import vaultFloorUrl from '../../../assets/sprites/ci_vault_floor.png';

const FATTY_BACK_KEY = 'ci_fatty_back';
const SAFE_BODY_KEY = 'ci_safe_body';
const SAFE_DOOR_KEY = 'ci_safe_door';
const SAFE_DIAL_KEY = 'ci_safe_dial';
const TARGET_NOTCH_KEY = 'ci_target_notch';
const VAULT_FLOOR_KEY = 'ci_vault_floor';

const TREAT_KEYS = [
  { key: 'ci_treat_pizza', url: treatPizzaUrl },
  { key: 'ci_treat_burger', url: treatBurgerUrl },
  { key: 'ci_treat_cake', url: treatCakeUrl },
];

export default {
  id: 'crack_it',
  title: 'Crack It!',
  prompt: 'CRACK IT!',
  control: 'twist',
  durationSec: 4.6,
  winOnTimeout: false,
  showHills: false,
  usesMatter: false,
  iconShapes: [
    { tag: 'rect', x: 8, y: 8, width: 48, height: 48, rx: 10, fill: '#55a59f' },
    { tag: 'circle', cx: 32, cy: 32, r: 17, fill: '#f8f2e4' },
    { tag: 'polygon', points: '32,16 27,26 37,26', fill: '#e9ba4b' },
    { tag: 'circle', cx: 32, cy: 32, r: 5, fill: '#d9aa42' },
  ],

  preload(scene) {
    const sprites = [
      [FATTY_BACK_KEY, fattyBackUrl],
      [SAFE_BODY_KEY, safeBodyUrl],
      [SAFE_DOOR_KEY, safeDoorUrl],
      [SAFE_DIAL_KEY, safeDialUrl],
      [TARGET_NOTCH_KEY, targetNotchUrl],
      [VAULT_FLOOR_KEY, vaultFloorUrl],
    ];
    for (const [key, url] of sprites) {
      if (!scene.textures.exists(key)) {
        scene.load.image(key, url);
      }
    }
    for (const t of TREAT_KEYS) {
      if (!scene.textures.exists(t.key)) {
        scene.load.image(t.key, t.url);
      }
    }
  },

  // Difficulty scales by (a) shorter time & tighter tolerance and (b) multiple sequential locks
  getDifficulty(level = 1) {
    if (level <= 2) {
      return {
        tier: 1,
        lockCount: 1,
        durationSec: Math.max(3.6, 4.6 - (level - 1) * 0.3),
        toleranceDeg: 18,
      };
    }
    if (level <= 5) {
      return {
        tier: 2,
        lockCount: 2,
        durationSec: Math.max(3.9, 5.1 - (level - 3) * 0.35),
        toleranceDeg: 15,
      };
    }
    return {
      tier: 3,
      lockCount: 3,
      durationSec: Math.max(4.1, 5.3 - Math.min(0.9, (level - 6) * 0.25)),
      toleranceDeg: 13,
    };
  },

  createLogic(scene, sdk) {
    const { width } = scene.scale;
    const safeX = width / 2 + 16;
    const safeY = 314;
    const bodyW = 278;
    const bodyH = 286;
    // Cavity & door center (accounts for left barrel hinges & bottom stubby feet on ci_safe_body)
    const cx = safeX + 7;
    const cy = safeY - 8;
    const dialOffsetX = -5; // Centered inside the door panel to the left of the right-side brass handle
    const dialX = cx + dialOffsetX;
    const dialY = cy;
    const targetOrbitR = 78;
    const diff = this.getDifficulty(sdk.level || 1);

    // Generate sequential alternating CW/CCW lock targets
    let dir = Math.random() < 0.5 ? -1 : 1;
    let baseDeg = 0;
    const targets = [];
    for (let i = 0; i < diff.lockCount; i++) {
      const step = dir * (65 + Math.floor(Math.random() * 75));
      baseDeg = ((baseDeg + step + 540) % 360) - 180;
      targets.push(baseDeg);
      dir = -dir;
    }
    let currentLockIdx = 0;

    // 1. Cozy Indoor Heist Floor & Woven Rug (grounds both the heavy safe and Fatty!)
    scene.add
      .image(width / 2, 526, VAULT_FLOOR_KEY)
      .setDisplaySize(width, 228)
      .setDepth(4);

    // Soft cast contact shadow under the safe's stubby feet
    scene.add
      .ellipse(safeX + 3, safeY + 142, 236, 26, 0x2e1f14, 0.28)
      .setDepth(8);

    // 2. Heavy Vintage Papercraft Bank Safe Cabinet (outer shell, rivets, left hinges, feet, open cavity)
    scene.add
      .image(safeX, safeY, SAFE_BODY_KEY)
      .setDisplaySize(bodyW, bodyH)
      .setDepth(10);

    // Warm golden vault spotlight & radiating treasure rays inside the recessed cavity
    const vaultGlow = scene.add
      .circle(cx, cy + 4, 82, 0xffeaa0, 0)
      .setDepth(12);
    const vaultRays = scene.add.graphics({ x: cx, y: cy + 6 }).setAlpha(0).setDepth(12);
    vaultRays.fillStyle(0xfff3c2, 0.34);
    for (let i = 0; i < 10; i++) {
      const a0 = (i * Math.PI * 2) / 10;
      const a1 = a0 + 0.17;
      vaultRays.beginPath();
      vaultRays.moveTo(0, 0);
      vaultRays.lineTo(Math.cos(a0) * 92, Math.sin(a0) * 92);
      vaultRays.lineTo(Math.cos(a1) * 92, Math.sin(a1) * 92);
      vaultRays.closePath();
      vaultRays.fillPath();
    }

    // Soft shadow under the snack on the inner vault floor
    const treatShadow = scene.add
      .ellipse(cx, cy + 46, 108, 18, 0x162b2c, 0.45)
      .setVisible(false)
      .setDepth(13);

    // Random hidden papercraft snack sitting inside the vault (Pizza, Burger, or Cake)
    const chosenTreat = TREAT_KEYS[Math.floor(Math.random() * TREAT_KEYS.length)];
    const treatSprite = scene.add
      .image(cx, cy + 20, chosenTreat.key)
      .setVisible(false)
      .setDepth(14);
    const treatBaseScale = 132 / Math.max(treatSprite.width, treatSprite.height);
    treatSprite.setScale(treatBaseScale * 0.28);

    // 3. Hinged Armored Safe Door Container (pivots from the left brass hinge line!)
    const doorW = 216;
    const doorH = 210;
    const doorPivotX = cx - 104;
    const doorCenterLocalX = cx - doorPivotX;
    const dialLocalX = dialX - doorPivotX;
    const doorContainer = scene.add.container(doorPivotX, cy).setDepth(20);

    const doorImg = scene.add
      .image(doorCenterLocalX + 2, 0, SAFE_DOOR_KEY)
      .setDisplaySize(doorW, doorH);
    doorContainer.add(doorImg);

    // 4. Classic Brushed-Brass & Cream Combination Dial (centered on true geometric circle center)
    const dial = scene.add
      .image(dialLocalX, 0, SAFE_DIAL_KEY)
      .setDisplaySize(148, 148);
    doorContainer.add(dial);

    // 5. Coral & Brass Target Marker Badge mounted on the dial rim (points inward toward dial!)
    const targetImg = scene.add
      .image(dialLocalX, 0, TARGET_NOTCH_KEY)
      .setDisplaySize(24, 32);
    doorContainer.add(targetImg);

    const placeTargetNotch = (deg) => {
      const rad = ((deg - 90) * Math.PI) / 180;
      targetImg.setPosition(
        dialLocalX + Math.cos(rad) * targetOrbitR,
        Math.sin(rad) * targetOrbitR
      );
      targetImg.setRotation((deg * Math.PI) / 180);
      scene.tweens.add({
        targets: targetImg,
        scaleX: targetImg.scaleX * 1.26,
        scaleY: targetImg.scaleY * 1.26,
        duration: 140,
        yoyo: true,
        ease: 'Back.easeOut',
      });
    };
    placeTargetNotch(targets[0]);

    // Progress glow ring hugging the outer edge of the brass center hub
    const ringGfx = scene.add.graphics().setDepth(32);

    // 6. Tumbler Lock Pips above the safe (shows 1, 2, or 3 locks to crack!)
    const pipPills = [];
    if (diff.lockCount > 1) {
      const pipSpacing = 28;
      const startX = cx - ((diff.lockCount - 1) * pipSpacing) / 2;
      const pipY = safeY - bodyH / 2 - 16;
      for (let i = 0; i < diff.lockCount; i++) {
        const bg = scene.add
          .circle(startX + i * pipSpacing, pipY, 9.5, PAPER_PALETTE.creamDark)
          .setDepth(36);
        const fill = scene.add
          .circle(startX + i * pipSpacing, pipY, 6.5, PAPER_PALETTE.mustard)
          .setScale(0)
          .setDepth(37);
        pipPills.push({ bg, fill });
      }
    }

    // 7. Fatty Back-View standing on the heist floor, raised right paw gripping the safe dial!
    const fattyBaseX = safeX - 92;
    const fattyBaseY = 468;
    const fattyShadow = scene.add
      .image(fattyBaseX + 4, fattyBaseY + 6, FATTY_BACK_KEY)
      .setDisplaySize(148, 196)
      .setTint(0x3a2a1d)
      .setAlpha(0.22)
      .setDepth(44);
    const fattySprite = scene.add
      .image(fattyBaseX, fattyBaseY, FATTY_BACK_KEY)
      .setDisplaySize(148, 196)
      .setDepth(45);

    let holdZone = createHoldZone({
      targetDeg: targets[0],
      toleranceDeg: diff.toleranceDeg,
      holdSec: diff.lockCount > 1 ? 0.2 : 0.24,
      decayRate: 2.2,
    });
    let resolved = false;

    sdk.sensors.setRatchet(15);

    return {
      update(dt) {
        if (resolved) return;

        // Smooth damped 1.35x twist so wrists stay comfortable & dial glides smoothly
        const dialDeg = sdk.sensors.smoothAngle * 1.35;
        dial.setRotation((dialDeg * Math.PI) / 180);

        // Fatty subtly leans & shifts his paw as you turn the dial
        const swayRad = Math.max(-0.09, Math.min(0.09, dialDeg * 0.0014));
        fattySprite.setRotation(swayRad);
        fattyShadow.setRotation(swayRad);

        const state = holdZone.step(dialDeg, dt);
        drawRadialProgressArc(ringGfx, dialX, dialY, 31, state.progress);

        if (state.completed) {
          sdk.sfx.play('unlock');
          sdk.sensors.hapticTick('heavy');
          ringGfx.clear();

          // Light up cracked tumbler pip
          if (pipPills[currentLockIdx]) {
            scene.tweens.add({
              targets: pipPills[currentLockIdx].fill,
              scaleX: 1,
              scaleY: 1,
              duration: 180,
              ease: 'Back.easeOut',
            });
          }

          currentLockIdx += 1;
          if (currentLockIdx < targets.length) {
            // Advance to next lock in sequence!
            sdk.juice.pop(dial, { scaleMult: 1.07, duration: 120 });
            sdk.juice.confetti(cx, safeY - bodyH / 2 - 14, { count: 6 });
            placeTargetNotch(targets[currentLockIdx]);
            holdZone = createHoldZone({
              targetDeg: targets[currentLockIdx],
              toleranceDeg: diff.toleranceDeg,
              holdSec: 0.2,
              decayRate: 2.2,
            });
          } else {
            // All locks cracked! Trigger celebratory safe-open snack reveal!
            resolved = true;
            sdk.sensors.setRatchet(0);
            sdk.win(900);
          }
        }
      },

      onOutcome(won) {
        resolved = true;
        ringGfx.clear();
        if (!won) return;

        // Hide tumbler pips for a clean celebratory reveal
        for (const p of pipPills) {
          p.bg.setVisible(false);
          p.fill.setVisible(false);
        }

        // 1. Swing the heavy armored safe door wide open on its left brass hinges
        scene.tweens.add({
          targets: doorContainer,
          scaleX: 0.06,
          duration: 260,
          ease: 'Cubic.easeInOut',
        });

        // 2. Golden treasure glow + rotating papercraft light rays bursting from the vault
        scene.tweens.add({
          targets: vaultGlow,
          alpha: 0.34,
          scaleX: 1.12,
          scaleY: 1.12,
          duration: 300,
          delay: 90,
          ease: 'Quad.easeOut',
        });
        scene.tweens.add({
          targets: vaultRays,
          alpha: 0.9,
          rotation: 0.55,
          duration: 820,
          delay: 100,
          ease: 'Quad.easeOut',
        });

        // 3. Pop the hidden papercraft snack onto the vault shelf with a lively celebratory bob
        treatShadow.setVisible(true);
        treatSprite.setVisible(true);
        scene.tweens.add({
          targets: treatSprite,
          scaleX: treatBaseScale * 1.12,
          scaleY: treatBaseScale * 1.12,
          y: cy + 12,
          duration: 380,
          delay: 120,
          ease: 'Back.easeOut',
          onComplete: () => {
            scene.tweens.add({
              targets: treatSprite,
              y: cy + 6,
              duration: 220,
              yoyo: true,
              repeat: 1,
              ease: 'Sine.easeInOut',
            });
          },
        });

        // 4. Sparkling cut-paper gold stars popping out of the open vault mouth
        for (let i = 0; i < 6; i++) {
          const angle = -Math.PI * 0.85 + (i / 5) * Math.PI * 0.7;
          const dist = 76 + (i % 2) * 26;
          const star = scene.add
            .star(cx, cy, 4, 4, 10, i % 2 === 0 ? 0xf6d56b : 0xfff5d6)
            .setScale(0.2)
            .setDepth(48);
          scene.tweens.add({
            targets: star,
            x: cx + Math.cos(angle) * dist,
            y: cy + Math.sin(angle) * dist - 14,
            scaleX: 1.1,
            scaleY: 1.1,
            angle: 90,
            alpha: 0,
            duration: 580,
            delay: 110 + i * 35,
            ease: 'Cubic.easeOut',
            onComplete: () => star.destroy(),
          });
        }

        // 5. Fatty excited double-hop + joyful wiggle + paper confetti (zero floating text!)
        scene.tweens.add({
          targets: [fattySprite, fattyShadow],
          y: '-=20',
          duration: 165,
          yoyo: true,
          repeat: 1,
          ease: 'Back.easeOut',
        });

        sdk.juice.confetti(cx, cy - 6, { count: 22 });
      },
    };
  },
};
