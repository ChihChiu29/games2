// Twistrio Microgame #1 — DON'T WAKE!
// Faithful Style #1 Tactile Papercraft rendition of demo/art/style_1_papercraft.jpg.
// Twist the phone smoothly to keep the striped coral-and-teal paper ball from bonking the sleeping paper cat.

import {
  PAPER_PALETTE,
  applyPaperGrain,
  createPaperTexture,
  createBrassPinSprite,
} from '../../../core/paper_kit.js';

function drawPaperCat(ctx, w, h, awake) {
  const cx = w / 2;
  const cy = h / 2 + 8;

  // 1. Curled cream paper body with soft drop shadow (ZERO black outline!)
  ctx.save();
  ctx.shadowColor = 'rgba(48, 32, 16, 0.28)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetX = 2;
  ctx.shadowOffsetY = 6;
  ctx.fillStyle = PAPER_PALETTE.creamLightCss;
  ctx.beginPath();
  ctx.ellipse(cx - 10, cy + 4, 34, 22, -0.05, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Calico peach back patch (layered cutout)
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cx - 10, cy + 4, 34, 22, -0.05, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = PAPER_PALETTE.peachCss;
  ctx.beginPath();
  ctx.ellipse(cx - 20, cy - 12, 18, 12, -0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 2. Curled striped peach tail wrapping around the left
  ctx.save();
  ctx.shadowColor = 'rgba(48, 32, 16, 0.22)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 3;
  ctx.strokeStyle = PAPER_PALETTE.peachCss;
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx - 24, cy + 10, 17, Math.PI * 0.45, Math.PI * 1.15, false);
  ctx.stroke();
  // Cream tip stripe on tail
  ctx.strokeStyle = PAPER_PALETTE.creamLightCss;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(cx - 24, cy + 10, 17, Math.PI * 0.55, Math.PI * 0.78, false);
  ctx.stroke();
  ctx.restore();

  // 3. Cute tucked front paws
  ctx.save();
  ctx.shadowColor = 'rgba(48, 32, 16, 0.2)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = PAPER_PALETTE.creamLightCss;
  ctx.beginPath();
  ctx.ellipse(cx + 12, cy + 21, 10, 6, 0.1, 0, Math.PI * 2);
  ctx.ellipse(cx + 26, cy + 21, 9, 5.5, -0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 4. Layered cat head + pointed ears
  const hx = cx + 22;
  const hy = cy + 2;
  ctx.save();
  ctx.shadowColor = 'rgba(48, 32, 16, 0.26)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetX = 1;
  ctx.shadowOffsetY = 4;
  ctx.fillStyle = PAPER_PALETTE.creamLightCss;

  // Left ear
  ctx.beginPath();
  ctx.moveTo(hx - 18, hy - 8);
  ctx.lineTo(hx - 14, hy - 28);
  ctx.lineTo(hx - 2, hy - 14);
  ctx.closePath();
  ctx.fill();

  // Right ear
  ctx.beginPath();
  ctx.moveTo(hx + 4, hy - 14);
  ctx.lineTo(hx + 20, hy - 26);
  ctx.lineTo(hx + 18, hy - 6);
  ctx.closePath();
  ctx.fill();

  // Rounded head
  ctx.beginPath();
  ctx.ellipse(hx, hy, 22, 17, 0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Peach inner ears & forehead tabby stripes + right cheek patch
  ctx.fillStyle = PAPER_PALETTE.peachCss;
  ctx.beginPath();
  ctx.moveTo(hx - 15, hy - 11);
  ctx.lineTo(hx - 13, hy - 23);
  ctx.lineTo(hx - 6, hy - 14);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(hx + 7, hy - 13);
  ctx.lineTo(hx + 17, hy - 22);
  ctx.lineTo(hx + 16, hy - 8);
  ctx.closePath();
  ctx.fill();

  // Right cheek peach spot
  ctx.beginPath();
  ctx.arc(hx + 13, hy - 5, 9, 0, Math.PI * 2);
  ctx.fill();

  // Forehead stripes
  ctx.strokeStyle = PAPER_PALETTE.peachCss;
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(hx - 3, hy - 15);
  ctx.lineTo(hx - 4, hy - 8);
  ctx.moveTo(hx + 2, hy - 16);
  ctx.lineTo(hx + 1, hy - 9);
  ctx.stroke();

  // Whiskers
  ctx.strokeStyle = '#c58a5e';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(hx - 15, hy + 1);
  ctx.lineTo(hx - 24, hy - 1);
  ctx.moveTo(hx - 15, hy + 5);
  ctx.lineTo(hx - 24, hy + 6);
  ctx.moveTo(hx + 16, hy + 2);
  ctx.lineTo(hx + 25, hy + 1);
  ctx.moveTo(hx + 16, hy + 6);
  ctx.lineTo(hx + 24, hy + 8);
  ctx.stroke();

  // Tiny coral nose + sweet mouth
  ctx.fillStyle = PAPER_PALETTE.coralCss;
  ctx.beginPath();
  ctx.moveTo(hx - 3.5, hy + 3);
  ctx.lineTo(hx + 3.5, hy + 3);
  ctx.lineTo(hx, hy + 7);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#6c4932';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(hx - 3, hy + 7.5, 3, 0, Math.PI * 0.85, false);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(hx + 3, hy + 7.5, 3, Math.PI * 0.15, Math.PI, false);
  ctx.stroke();

  // Eyes
  if (awake) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(hx - 8, hy - 3, 5.2, 0, Math.PI * 2);
    ctx.arc(hx + 8, hy - 2, 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PAPER_PALETTE.inkCss;
    ctx.beginPath();
    ctx.arc(hx - 8, hy - 3, 2.6, 0, Math.PI * 2);
    ctx.arc(hx + 8, hy - 2, 2.6, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.strokeStyle = PAPER_PALETTE.inkCss;
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(hx - 8, hy - 3, 4.2, 0.2, Math.PI - 0.2, false);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(hx + 8, hy - 2, 4.2, 0.2, Math.PI - 0.2, false);
    ctx.stroke();
  }

  applyPaperGrain(ctx, w, h, awake ? 29 : 23);
}

export default {
  id: 'dont_wake',
  title: "Don't Wake!",
  prompt: "DON'T WAKE!",
  control: 'twist',
  durationSec: 4.5,
  winOnTimeout: true,
  showHills: true,
  usesMatter: false,

  createLogic(scene, sdk) {
    const { width, height } = scene.scale;
    const pivotX = width / 2;
    const pivotY = height * 0.58;
    const plankLen = 294;
    const plankHalf = plankLen / 2;
    const plankH = 22;
    const ballR = 24;

    // 1. Matte teal rounded-tip fulcrum triangle (NO black outline, soft shadow)
    createPaperTexture(scene, 'dw_fulcrum', 120, 118, (ctx, w, h) => {
      ctx.save();
      ctx.shadowColor = 'rgba(42, 28, 16, 0.28)';
      ctx.shadowBlur = 12;
      ctx.shadowOffsetX = 2;
      ctx.shadowOffsetY = 7;
      ctx.fillStyle = PAPER_PALETTE.tealCss;
      ctx.beginPath();
      ctx.moveTo(w / 2 - 9, 14);
      ctx.quadraticCurveTo(w / 2, 4, w / 2 + 9, 14);
      ctx.lineTo(w - 14, h - 18);
      ctx.lineTo(14, h - 18);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      applyPaperGrain(ctx, w, h, 31);
    });
    scene.add.image(pivotX, pivotY + 38, 'dw_fulcrum').setDisplaySize(120, 118).setDepth(15);

    // 2. Matte mustard seesaw plank (NO black outline, soft shadow)
    createPaperTexture(scene, 'dw_plank', plankLen + 28, plankH + 28, (ctx, w, h) => {
      ctx.save();
      ctx.shadowColor = 'rgba(48, 32, 16, 0.28)';
      ctx.shadowBlur = 10;
      ctx.shadowOffsetX = 1;
      ctx.shadowOffsetY = 6;
      ctx.fillStyle = PAPER_PALETTE.mustardCss;
      ctx.fillRect(14, 14, plankLen, plankH);
      // Subtle top edge paper highlight
      ctx.fillStyle = 'rgba(255, 250, 225, 0.35)';
      ctx.fillRect(14, 14, plankLen, 1.5);
      ctx.restore();
      applyPaperGrain(ctx, w, h, 37);
    });

    // 3. Sleeping & Awake papercraft cat textures
    createPaperTexture(scene, 'dw_cat_sleep', 112, 86, (ctx, w, h) => drawPaperCat(ctx, w, h, false));
    createPaperTexture(scene, 'dw_cat_awake', 112, 86, (ctx, w, h) => drawPaperCat(ctx, w, h, true));

    // 4. Striped coral-and-teal cut-paper ball (exact match to style_1_papercraft.jpg)
    const ballTexSize = ballR * 2 + 24;
    createPaperTexture(scene, 'dw_ball', ballTexSize, ballTexSize, (ctx, w, h) => {
      const cx = w / 2;
      const cy = h / 2;
      ctx.save();
      ctx.shadowColor = 'rgba(48, 32, 16, 0.30)';
      ctx.shadowBlur = 9;
      ctx.shadowOffsetX = 2;
      ctx.shadowOffsetY = 5;
      ctx.fillStyle = PAPER_PALETTE.coralCss;
      ctx.beginPath();
      ctx.arc(cx, cy, ballR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Layered curved teal paper stripe
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, ballR, 0, Math.PI * 2);
      ctx.clip();
      ctx.shadowColor = 'rgba(40, 24, 12, 0.25)';
      ctx.shadowBlur = 3;
      ctx.shadowOffsetY = 2;
      ctx.strokeStyle = PAPER_PALETTE.tealCss;
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(cx - 12, cy - 10, ballR + 4, 0.15, Math.PI * 0.85, false);
      ctx.stroke();
      ctx.restore();
      applyPaperGrain(ctx, w, h, 41);
    });

    // Assemble rotating seesaw container
    const seesaw = scene.add.container(pivotX, pivotY).setDepth(25);
    const plankImg = scene.add
      .image(0, 0, 'dw_plank')
      .setDisplaySize(plankLen + 28, plankH + 28);
    seesaw.add(plankImg);

    // Sleeping cat on the LEFT side (matching style_1_papercraft.jpg!)
    const catX = -plankHalf + 56;
    const catY = -plankH / 2 - 28;
    const catSprite = scene.add
      .image(catX, catY, 'dw_cat_sleep')
      .setDisplaySize(112, 86);
    seesaw.add(catSprite);

    // Raised cut-paper Z Z Z letters
    const zzz = scene.add
      .text(catX + 36, catY - 36, 'z Z', {
        fontFamily: '"Trebuchet MS", "Arial Black", sans-serif',
        fontSize: '20px',
        fontStyle: 'bold',
        color: PAPER_PALETTE.creamLightCss,
      })
      .setOrigin(0.5)
      .setShadow(1, 3, 'rgba(60, 42, 24, 0.35)', 4, false, true);
    seesaw.add(zzz);

    // Rolling ball starts on the RIGHT side (matching style_1_papercraft.jpg!)
    const ball = scene.add
      .image(76, -plankH / 2 - ballR + 1, 'dw_ball')
      .setDisplaySize(ballTexSize, ballTexSize);
    seesaw.add(ball);

    // 3D metallic brass split-pin brad right over the pivot
    createBrassPinSprite(scene, pivotX, pivotY, 11, 35);

    // Silky-smooth arcade seesaw physics (NO artificial wobble fighting the player!)
    let ballPos = 74;
    let ballVel = -22; // gentle initial roll toward the sleeping cat
    let elapsed = 0;
    let resolved = false;

    sdk.sensors.recenter();
    sdk.sensors.setRatchet(0);

    return {
      update(dt) {
        if (resolved) return;
        elapsed += dt;

        // Smooth filtered angle from SensorInput (zero stutter, natural wrist feel)
        const boardDeg = Math.max(-24, Math.min(24, sdk.sensors.smoothAngle * 0.85));
        const boardRad = (boardDeg * Math.PI) / 180;
        seesaw.setRotation(boardRad);

        // Gravity roll along the inclined plank with gentle damping
        const gravityAccel = Math.sin(boardRad) * 580 * sdk.tempo;
        ballVel = ballVel * Math.exp(-1.15 * dt) + gravityAccel * dt;
        ballPos += ballVel * dt;

        ball.x = ballPos;
        ball.rotation = ballPos / ballR;

        // Subtle peaceful cat breathing + floating Zzz
        catSprite.scaleY = 0.5 * (1 + Math.sin(elapsed * 3.2) * 0.025);
        zzz.y = catY - 36 + Math.sin(elapsed * 3.6) * 4;

        // Bonk the sleeping cat on the left!
        if (ballPos <= catX + 34 + ballR) {
          resolved = true;
          catSprite.setTexture('dw_cat_awake');
          zzz.setText('!!');
          zzz.setColor(PAPER_PALETTE.coralCss);
          sdk.sfx.play('wakeup');
          sdk.sensors.hapticTick('heavy');
          scene.tweens.add({
            targets: catSprite,
            y: catY - 30,
            duration: 140,
            yoyo: true,
            ease: 'Quad.easeOut',
          });
          sdk.lose();
          return;
        }

        // Fall off the right edge!
        if (ballPos > plankHalf + 12) {
          resolved = true;
          sdk.sensors.hapticTick('medium');
          sdk.lose();
        }
      },
    };
  },
};
