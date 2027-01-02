/* ============================================================================
 * SOUL FIST — Shared Pixel-Art Renderer & Asset Loader (tests/render_engine.js)
 * Single source of truth for sprite caching, 16-color VFX rendering, 5x7
 * bitmap font, asset loading, player/FX overlays, and bottom GBA HUD across
 * all HTML test arenas.
 * ============================================================================ */
(function (root) {
  'use strict';

  const FLASH_PAL = {
    K:'#fff', D:'#fff', B:'#fff', L:'#fff', S:'#fff', s:'#fff', H:'#fff', W:'#fff',
    M:'#fff', P:'#fff', R:'#fff', r:'#fff', O:'#fff', G:'#fff', Y:'#fff', T:'#fff'
  };

  const FONT5X7 = {
    'A':['01110','10001','10001','11111','10001','10001','10001'],
    'B':['11110','10001','10001','11110','10001','10001','11110'],
    'C':['01110','10001','10000','10000','10000','10001','01110'],
    'D':['11110','10001','10001','10001','10001','10001','11110'],
    'E':['11111','10000','10000','11110','10000','10000','11111'],
    'F':['11111','10000','10000','11110','10000','10000','10000'],
    'G':['01110','10001','10000','10111','10001','10001','01110'],
    'H':['10001','10001','10001','11111','10001','10001','10001'],
    'I':['11111','00100','00100','00100','00100','00100','11111'],
    'J':['00111','00010','00010','00010','10010','10010','01100'],
    'K':['10001','10010','10100','11000','10100','10010','10001'],
    'L':['10000','10000','10000','10000','10000','10000','11111'],
    'M':['10001','11011','10101','10101','10001','10001','10001'],
    'N':['10001','11001','10101','10011','10001','10001','10001'],
    'O':['01110','10001','10001','10001','10001','10001','01110'],
    'P':['11110','10001','10001','11110','10000','10000','10000'],
    'Q':['01110','10001','10001','10001','10101','10010','01101'],
    'R':['11110','10001','10001','11110','10100','10010','10001'],
    'S':['01111','10000','10000','01110','00001','00001','11110'],
    'T':['11111','00100','00100','00100','00100','00100','00100'],
    'U':['10001','10001','10001','10001','10001','10001','01110'],
    'V':['10001','10001','10001','10001','01010','01010','00100'],
    'W':['10001','10001','10001','10101','10101','11011','10001'],
    'X':['10001','10001','01010','00100','01010','10001','10001'],
    'Y':['10001','10001','01010','00100','00100','00100','00100'],
    'Z':['11111','00001','00010','00100','01000','10000','11111'],
    '0':['01110','10011','10101','10101','11001','10001','01110'],
    '1':['00100','01100','00100','00100','00100','00100','01110'],
    '2':['01110','10001','00001','00110','01000','10000','11111'],
    '3':['11110','00001','00001','01110','00001','00001','11110'],
    '4':['00010','00110','01010','10010','11111','00010','00010'],
    '5':['11111','10000','11110','00001','00001','10001','01110'],
    '6':['01110','10000','11110','10001','10001','10001','01110'],
    '7':['11111','00001','00010','00100','01000','01000','01000'],
    '8':['01110','10001','10001','01110','10001','10001','01110'],
    '9':['01110','10001','10001','01111','00001','00010','01100'],
    ' ':['00000','00000','00000','00000','00000','00000','00000'],
    '-':['00000','00000','00000','11111','00000','00000','00000'],
    '+':['00000','00100','00100','11111','00100','00100','00000'],
    ':':['00000','00100','00100','00000','00100','00100','00000'],
    '/':['00001','00010','00010','00100','01000','01000','10000'],
    '!':['00100','00100','00100','00100','00100','00000','00100'],
    '.':['00000','00000','00000','00000','00000','00100','00100'],
    '(':['00100','01000','10000','10000','10000','01000','00100'],
    ')':['00100','00010','00001','00001','00001','00010','00100'],
    '>':['10000','01000','00100','00010','00100','01000','10000'],
    '%':['11001','11010','00100','00100','01011','10011','00000'],
    '[':['01110','01000','01000','01000','01000','01000','01110'],
    ']':['01110','00010','00010','00010','00010','00010','01110'],
    '*':['00000','10101','01110','11111','01110','10101','00000'],
    ',':['00000','00000','00000','00000','00100','00100','01000'],
    '?':['01110','10001','00010','00100','00100','00000','00100'],
    '\'':['00100','00100','01000','00000','00000','00000','00000'],
    '_':['00000','00000','00000','00000','00000','00000','11111'],
    '&':['01100','10010','10100','01000','10101','10010','01101'],
    '→':['00000','00100','00010','11111','00010','00100','00000'],
    '←':['00000','00100','01000','11111','01000','00100','00000'],
    '↑':['00100','01110','10101','00100','00100','00100','00000'],
    '↓':['00000','00100','00100','00100','10101','01110','00100'],
  };

  const sprCache = new Map();

  function getSpriteCanvas(rows, pal, flip, tag) {
    const key = tag + (flip ? 'F' : 'N') + rows.length + 'x' + rows[0].length + rows[Math.floor(rows.length / 2)];
    if (sprCache.has(key)) return sprCache.get(key);
    const h = rows.length, w = rows[0].length;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    for (let y = 0; y < h; y++) {
      const row = rows[y];
      for (let x = 0; x < w; x++) {
        const ch = row[x];
        if (ch === '.') continue;
        g.fillStyle = pal[ch] || '#ff00ff';
        g.fillRect(flip ? (w - 1 - x) : x, y, 1, 1);
      }
    }
    sprCache.set(key, c);
    return c;
  }

  function drawVfxSprite(ctx, vfxData, vfxName, palName, x, y, flip, scaleX, scaleY) {
    const spr = vfxData && vfxData.sprites && vfxData.sprites[vfxName];
    const rows = Array.isArray(spr) ? spr : (spr && spr.rows);
    if (!rows || !rows.length) return;
    const pal = vfxData.palettes[palName] || vfxData.palettes[(spr && spr.default_pal) || 'VIOLET'] || vfxData.palettes.VIOLET;
    const sc = getSpriteCanvas(rows, pal, !!flip, 'V_' + palName + '_' + vfxName);
    const dw = Math.max(1, Math.round(sc.width * (scaleX || 1)));
    const dh = Math.max(1, Math.round(sc.height * (scaleY || 1)));
    ctx.drawImage(sc, Math.round(x - dw / 2), Math.round(y - dh / 2), dw, dh);
  }

  function drawText(ctx, x, y, text, color, shadow) {
    const col = color || '#fff';
    const sh = shadow === undefined ? '#000' : shadow;
    const s = String(text).toUpperCase();
    let cx = Math.round(x);
    const cy = Math.round(y);
    for (let i = 0; i < s.length; i++) {
      const g = FONT5X7[s[i]] || FONT5X7[' '];
      for (let r = 0; r < 7; r++) {
        for (let c = 0; c < 5; c++) {
          if (g[r][c] === '1') {
            if (sh) { ctx.fillStyle = sh; ctx.fillRect(cx + c + 1, cy + r + 1, 1, 1); }
            ctx.fillStyle = col; ctx.fillRect(cx + c, cy + r, 1, 1);
          }
        }
      }
      cx += 6;
    }
  }

  async function loadCoreAssets(playableIds) {
    const ids = playableIds || ['CHAR_KURO', 'CHAR_SHION', 'CHAR_KAI'];
    const [animsRes, charsRes, enemiesRes, vfxRes] = await Promise.all([
      fetch('data/anims_index.json', { cache: 'no-store' }),
      fetch('data/characters_index.json', { cache: 'no-store' }),
      fetch('data/enemies_sprites.json', { cache: 'no-store' }),
      fetch('data/vfx_sprites.json', { cache: 'no-store' }),
    ]);
    const animsData = await animsRes.json();
    const charsData = await charsRes.json();
    const ENEMY_SPRITES = (await enemiesRes.json()).enemies;
    const VFX_DATA = await vfxRes.json();

    const ANIMS = {};
    const charPal16 = {};
    const animPromises = [];
    for (const cid of ids) {
      const cObj = charsData.characters.find(c => c.id === cid);
      if (cObj) charPal16[cid] = cObj.palette16;
      for (const a of animsData.anims.filter(x => x.character === cid)) {
        animPromises.push(
          fetch(a.path, { cache: 'no-store' })
            .then(r => r.json())
            .then(d => { ANIMS[a.anim_id] = d; })
        );
      }
    }
    for (const runId of ['kuro_run', 'shion_run', 'kai_run']) {
      animPromises.push(
        fetch('assets_src/anims/' + runId + '.json', { cache: 'no-store' })
          .then(r => r.ok ? r.json() : null)
          .then(d => { if (d) ANIMS[runId] = d; })
      );
    }
    await Promise.all(animPromises);
    return { ANIMS, charPal16, ENEMY_SPRITES, VFX_DATA };
  }

  /** Unified tumbling/shrinking chasm-fall sprite draw shared by Player & Enemies. */
  function drawChasmFallSprite(ctx, sc, px, py, z, face, tick, baseScale) {
    const bs = baseScale || 1.0;
    const drop = Math.max(0, -(z || 0));
    const scale = Math.max(0.32, 1.0 - drop * 0.0085) * bs;
    const angle = (tick * 0.28) * (face >= 0 ? 1 : -1);
    ctx.save();
    ctx.globalAlpha = Math.max(0.22, 1.0 - drop * 0.011);
    ctx.translate(Math.round(px), Math.round(py - sc.height * bs * 0.5 + drop));
    ctx.rotate(angle);
    ctx.scale(scale, scale);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sc, -Math.round(sc.width / 2), -Math.round(sc.height / 2));
    ctx.restore();
  }

  function drawPlayer(ctx, player, fighter, charId, charPal16, ox, oy, tick, showHitboxes) {
    let frame = fighter.idleFrame();
    if (player.state === 'fall' || player.state === 'dead') {
      frame = (fighter.airFrame && fighter.airFrame()) || fighter.idleFrame();
    } else if (player.state === 'walk' || player.state === 'dodge') {
      const wf = fighter.walkFrames();
      const stepDiv = player.sprinting || player.state === 'dodge' ? 4 : 6;
      frame = wf[Math.floor(tick / stepDiv) % wf.length] || fighter.idleFrame();
    } else if ((player.state === 'atk' || player.state === 'air_atk' || player.state === 'skill') && player.anim) {
      frame = player.anim.frames[Math.min(player.fIdx, player.anim.frames.length - 1)];
    }
    const px = Math.round(player.x - ox), py = Math.round(player.y - oy);
    if (player.state !== 'fall') {
      ctx.fillStyle = player.state === 'dead' ? 'rgba(0,0,0,0.55)' : 'rgba(0,0,0,0.45)';
      ctx.fillRect(px - (player.state === 'dead' ? 14 : 10), py - 2, player.state === 'dead' ? 28 : 20, 4);
    }
    if (frame && frame.rows) {
      const pal = player.flash > 0 ? FLASH_PAL : charPal16[charId];
      const flip = player.face < 0;
      const sc = getSpriteCanvas(frame.rows, pal, flip, 'P_' + charId + (player.flash > 0 ? 'W' : ''));
      const ax = flip ? (sc.width - (frame.anchor_x || Math.floor(sc.width / 2))) : (frame.anchor_x || Math.floor(sc.width / 2));
      if (player.state === 'fall') {
        drawChasmFallSprite(ctx, sc, px, py, player.z, player.face, tick, 1.0);
      } else if (player.state === 'dead') {
        const elapsed = 110 - (player.deadT || 0);
        const tiltFrac = Math.min(1, elapsed / 24);
        const angle = (-player.face) * (Math.PI * 0.5) * tiltFrac;
        ctx.save();
        ctx.globalAlpha = player.deadT < 22 ? Math.max(0.25, player.deadT / 22) : 0.92;
        ctx.translate(Math.round(px), Math.round(py - 6 - player.z));
        ctx.rotate(angle);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(sc, -Math.round(sc.width / 2), -Math.round(sc.height * 0.85));
        ctx.restore();
      } else {
        if (player.state === 'dodge') ctx.globalAlpha = 0.65;
        ctx.drawImage(sc, Math.round(px - ax), Math.round(py - sc.height - player.z));
        ctx.globalAlpha = 1;
        if (player.state === 'drink' && (player.drinkDur || 0) > 0) {
          const headY = Math.round(py - sc.height - player.z - 10);
          const windup = Math.max(1, (player.drinkDur || 44) - 10);
          const prog = player.drinkApplied
            ? 1
            : Math.max(0, Math.min(1, ((player.drinkDur || 44) - (player.drinkT || 0)) / windup));
          const col = player.drinkApplied ? '#ffea70' : '#68e888';
          const hi = player.drinkApplied ? '#ffffff' : '#d8ffe4';
          drawShrineIcon(ctx, 'flask', px - 15, headY - 2, col, hi);
          ctx.fillStyle = '#07050c';
          ctx.fillRect(px - 6, headY, 22, 5);
          ctx.fillStyle = '#18242c';
          ctx.fillRect(px - 5, headY + 1, 20, 3);
          ctx.fillStyle = col;
          ctx.fillRect(px - 5, headY + 1, Math.round(20 * prog), 3);
        }
      }
    }
    if (showHitboxes && player.state !== 'fall' && player.state !== 'dead') {
      ctx.strokeStyle = '#60ff90';
      ctx.strokeRect(px - player.radius, py - 6, player.radius * 2, 10);
    }
  }

  function drawDeathOverlay(ctx, world, W, PLAY_H) {
    const p = world.player;
    if (p.state !== 'dead') return;
    const elapsed = 110 - (p.deadT || 0);
    const fade = Math.min(0.76, elapsed / 38);
    ctx.save();
    ctx.fillStyle = `rgba(18, 4, 8, ${fade.toFixed(2)})`;
    ctx.fillRect(0, 0, W, PLAY_H);
    if (elapsed >= 18) {
      const txtAlpha = Math.min(1, (elapsed - 18) / 22);
      ctx.globalAlpha = txtAlpha;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
      ctx.fillRect(0, Math.floor(PLAY_H * 0.38), W, 34);
      ctx.fillStyle = '#a02030';
      ctx.fillRect(0, Math.floor(PLAY_H * 0.38), W, 1);
      ctx.fillRect(0, Math.floor(PLAY_H * 0.38) + 33, W, 1);
      const title = 'YOU DIED';
      const sub = p.souls > 0 ? 'SOULS DROPPED AT DEATH SPOT' : 'RETURNING TO BONFIRE...';
      drawText(ctx, Math.floor((W - title.length * 6) / 2), Math.floor(PLAY_H * 0.38) + 8, title, '#ff4058');
      drawText(ctx, Math.floor((W - sub.length * 6) / 2), Math.floor(PLAY_H * 0.38) + 20, sub, '#d8b0b8');
    }
    ctx.restore();
  }

  function drawGroundEffects(ctx, world, assets, ox, oy, EE) {
    const tick = world.tick;
    const vfxData = assets.VFX_DATA;
    const vfxAdapter = (name, x, y, pal, flip, sc) => drawVfxSprite(ctx, vfxData, name, pal, x, y, flip, sc, sc);

    for (const bz of world.burnZones) {
      drawVfxSprite(ctx, vfxData, ((tick >> 2) & 1) ? 'ground_flame_1' : 'ground_flame_0', 'VIOLET',
        Math.round(bz.x - ox), Math.round(bz.y - oy) - 6, false, Math.max(0.6, bz.rx / 22), 0.7);
    }
    for (const ai of world.afterimages) {
      if (!ai.rows) continue;
      ctx.save(); ctx.globalAlpha = Math.min(0.65, ai.life / 18);
      const sc = getSpriteCanvas(ai.rows, assets.charPal16[world.curChar], ai.face < 0, 'AI_' + world.curChar);
      const ax = ai.face < 0 ? (sc.width - ai.anchor) : ai.anchor;
      ctx.drawImage(sc, Math.round(ai.x - ox - ax), Math.round(ai.y - oy - sc.height - (ai.z || 0)));
      ctx.restore();
    }
    for (const pk of world.pickups) {
      EE.drawPickup(ctx, pk, { ox, oy, tick, drawVfxSprite: vfxAdapter });
    }
    if (world.bloodstain && world.bloodstain.souls > 0) {
      const bs = world.bloodstain;
      const bx = Math.round(bs.x - ox), by = Math.round(bs.y - oy);
      const pulse = 5 + Math.sin(tick * 0.18) * 2;
      ctx.save();
      ctx.fillStyle = 'rgba(110, 235, 255, 0.25)';
      ctx.beginPath(); ctx.arc(bx, by - 10, pulse + 4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#7ce8ff';
      ctx.beginPath(); ctx.arc(bx, by - 10, pulse * 0.55, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(bx - 1, by - 11, 2, 2);
      drawText(ctx, bx - 15, by - 26, bs.souls + 'S', '#7ce8ff');
      ctx.restore();
    }
  }

  function drawForegroundFX(ctx, world, assets, ox, oy, EE, showHitboxes) {
    const tick = world.tick;
    const vfxData = assets.VFX_DATA;
    const vfxAdapter = (name, x, y, pal, flip, sc) => drawVfxSprite(ctx, vfxData, name, pal, x, y, flip, sc, sc);

    for (const p of world.projectiles) {
      const px = Math.round(p.x - ox), py = Math.round(p.y - oy);
      const handled = (p.from === 'enemy') && EE.drawProjectile(ctx, p, { ox, oy, tick, drawVfxSprite: vfxAdapter });
      if (!handled) {
        const pSpr = (p.kind === 'shockwave' || p.kind === 'dark_crescent')
          ? (((tick >> 2) & 1) ? 'ground_flame_1' : 'ground_flame_0')
          : (p.kind === 'iai' ? 'iai_wave' : 'hadou_head_0');
        const wScale = (p.maxStrength && p.strength < p.maxStrength)
          ? (0.72 + 0.28 * Math.max(0, p.strength / p.maxStrength))
          : 1.0;
        drawVfxSprite(ctx, vfxData, pSpr, p.pal || 'CYAN', px, py, p.vx < 0, 0.85 * wScale, 0.85 * wScale);
      }
      if (showHitboxes) {
        ctx.strokeStyle = '#ffea70';
        ctx.strokeRect(px - p.radius, py - p.radius, p.radius * 2, p.radius * 2);
      }
    }

    for (const sb of world.slashBeams) {
      const bx = Math.round(sb.x - ox), by = Math.round(sb.y - oy - (sb.z || 0));
      if (sb.style === 'horizon') {
        for (let d = 0; d < sb.len; d += 22) {
          drawVfxSprite(ctx, vfxData, 'iai_wave', sb.pal, bx + sb.face * (d + 10), by, sb.face < 0, 1.0, Math.max(0.8, sb.h / 18));
        }
      } else if (sb.style === 'swallow') {
        drawVfxSprite(ctx, vfxData, 'swallow_arc', sb.pal, bx + sb.face * 18, by - 4, sb.face < 0, Math.max(1.0, sb.len / 44), Math.max(1.0, sb.h / 44));
      } else if (sb.style === 'oni_arc') {
        const pSpr = ((tick >> 1) & 1) ? 'oni_pillar_1' : 'oni_pillar_0';
        drawVfxSprite(ctx, vfxData, pSpr, sb.pal, bx + sb.face * 16, by - Math.round(sb.h * 0.45), sb.face < 0, Math.max(0.9, sb.len / 42), Math.max(0.9, sb.h / 48));
      } else if (sb.style === 'dusk_slam') {
        const pSpr = ((tick >> 1) & 1) ? 'oni_pillar_1' : 'oni_pillar_0';
        const gSpr = ((tick >> 1) & 1) ? 'ground_flame_1' : 'ground_flame_0';
        const fade = Math.max(0.55, sb.life / Math.max(1, sb.maxLife));
        drawVfxSprite(ctx, vfxData, gSpr, 'GOLD', bx, by - 4, false, Math.max(1.1, sb.len / 28) * fade, 0.9 * fade);
        drawVfxSprite(ctx, vfxData, pSpr, sb.pal || 'VIOLET', bx, by - Math.round(sb.h * 0.42), sb.face < 0, Math.max(1.0, sb.len / 38) * fade, Math.max(0.95, sb.h / 46) * fade);
      } else if (sb.style === 'shinku') {
        const sy = Math.max(1.0, (sb.h || 32) / 22);
        for (let d = 0; d < sb.len; d += 26) {
          drawVfxSprite(ctx, vfxData, 'hadou_head_0', sb.pal, bx + sb.face * (d + 12), by, sb.face < 0, 1.3, sy);
        }
      }
    }

    for (const sl of world.slashLines) {
      ctx.save(); ctx.globalAlpha = Math.min(1, sl.life / 10);
      ctx.strokeStyle = sl.color || '#a8f0ff'; ctx.lineWidth = sl.width || 2;
      ctx.beginPath();
      ctx.moveTo(Math.round(sl.x0 - ox), Math.round(sl.y0 - oy));
      ctx.lineTo(Math.round(sl.x1 - ox), Math.round(sl.y1 - oy));
      ctx.stroke();
      ctx.restore();
    }

    for (const v of world.vfx) {
      const vx = Math.round(v.x - ox), vy = Math.round(v.y - oy);
      if (v.kind === 'shion_slash') {
        drawVfxSprite(ctx, vfxData, 'iai_wave', 'CYAN', vx, vy, v.face < 0, 1.15, 0.9);
      } else if (v.kind === 'impact') {
        // Directional arcade hit-flash / starburst at actual contact point
        const ratio = v.t / (v.maxT || 8);
        const r = Math.round((v.radius || 12) * (1.25 - ratio * 0.45));
        ctx.save();
        ctx.globalAlpha = Math.min(1, ratio * 1.4);
        if (v.style === 'armor') {
          // Metallic crisp white-cyan cross spark for poised armor CLANK
          ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(vx - r, vy - r * 0.6); ctx.lineTo(vx + r, vy + r * 0.6);
          ctx.moveTo(vx + r, vy - r * 0.6); ctx.lineTo(vx - r, vy + r * 0.6);
          ctx.stroke();
          ctx.strokeStyle = '#7ce8ff'; ctx.lineWidth = 1;
          ctx.beginPath(); ctx.arc(vx, vy, Math.max(3, r * 0.65), 0, Math.PI * 2); ctx.stroke();
        } else if (v.style === 'break' || v.style === 'ko') {
          // Expanding golden/crimson shock-ring + 8-ray starburst
          ctx.strokeStyle = v.style === 'ko' ? '#ff5868' : '#ffea70';
          ctx.lineWidth = 2.5;
          ctx.beginPath(); ctx.arc(vx, vy, r * 1.35, 0, Math.PI * 2); ctx.stroke();
          ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5;
          for (let a = 0; a < 8; a++) {
            const ang = (a * Math.PI) / 4 + (v.seed || 0);
            ctx.beginPath();
            ctx.moveTo(vx + Math.cos(ang) * 4, vy + Math.sin(ang) * 4);
            ctx.lineTo(vx + Math.cos(ang) * r * 1.5, vy + Math.sin(ang) * r * 1.5);
            ctx.stroke();
          }
          drawVfxSprite(ctx, vfxData, 'hit_spark', v.style === 'ko' ? 'CRIMSON' : 'GOLD', vx, vy, false, 1.3, 1.3);
        } else if (v.style === 'bounce') {
          // Ground/wall bounce dust ring
          ctx.strokeStyle = '#ffd880'; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.ellipse(vx, vy, r * 1.1, Math.max(3, r * 0.4), 0, 0, Math.PI * 2); ctx.stroke();
        } else {
          // Light / heavy crisp contact-point impact flash + directional spikes
          const sc = v.style === 'heavy' ? 1.15 : 0.85;
          drawVfxSprite(ctx, vfxData, 'hit_spark', v.style === 'heavy' ? 'GOLD' : (v.pal || 'GOLD'), vx, vy, false, sc, sc);
          ctx.strokeStyle = '#ffffff'; ctx.lineWidth = v.style === 'heavy' ? 2 : 1.5;
          for (let a = 0; a < (v.style === 'heavy' ? 6 : 4); a++) {
            const ang = (a * Math.PI * 2) / (v.style === 'heavy' ? 6 : 4) + (v.seed || 0.3);
            ctx.beginPath();
            ctx.moveTo(vx + Math.cos(ang) * 3, vy + Math.sin(ang) * 3);
            ctx.lineTo(vx + Math.cos(ang) * r, vy + Math.sin(ang) * r);
            ctx.stroke();
          }
        }
        ctx.restore();
      } else if (v.kind === 'dust') {
        ctx.fillStyle = 'rgba(215,210,195,0.65)';
        const sz = Math.max(2, Math.round(v.t * 0.45));
        ctx.fillRect(vx - sz, vy - sz, sz * 2, sz);
      } else {
        // Crisp GBA pixel-art spark/ember (never spray giant hit_spark star sprites!)
        const ratio = v.t / (v.maxT || 14);
        const palColors = {
          VIOLET:  ['#ffffff', '#f4a8ff', '#a830e8'],
          CYAN:    ['#ffffff', '#88f0ff', '#2890e8'],
          GOLD:    ['#ffffff', '#ffea70', '#e88820'],
          CRIMSON: ['#ffffff', '#ff8070', '#d82838']
        }[v.pal || 'GOLD'] || ['#ffffff', '#ffea70', '#e88820'];
        const col = ratio > 0.65 ? palColors[0] : (ratio > 0.32 ? palColors[1] : palColors[2]);
        const sz = ratio > 0.45 ? 2 : 1;
        ctx.fillStyle = palColors[2];
        ctx.fillRect(vx - Math.round((v.vx || 0) * 0.9), vy - Math.round((v.vy || 0) * 0.9), sz, sz);
        ctx.fillStyle = col;
        ctx.fillRect(vx, vy, sz, sz);
      }
    }

    for (const fl of world.floats) {
      drawText(ctx, fl.x - ox - fl.text.length * 3, fl.y - oy, fl.text, fl.color);
    }
  }

  function drawBottomHud(ctx, world, fighter, opts) {
    const o = opts || {};
    const W = o.W || 320, H = o.H || 200, PLAY_H = o.PLAY_H || 172;
    const p = world.player;
    ctx.fillStyle = '#0d111a'; ctx.fillRect(0, PLAY_H, W, H - PLAY_H);
    ctx.fillStyle = '#2d3752'; ctx.fillRect(0, PLAY_H, W, 1);
    drawText(ctx, 6, PLAY_H + 4, fighter.name + ' LV.' + world.skillLv, fighter.accent);
    ctx.fillStyle = '#1b2030'; ctx.fillRect(6, PLAY_H + 13, 86, 5);
    const lowHp = p.hp > 0 && p.hp <= p.maxHp * 0.30;
    ctx.fillStyle = (lowHp && ((world.tick >> 3) & 1)) ? '#ff6878' : '#e03848';
    ctx.fillRect(6, PLAY_H + 13, Math.round(86 * Math.max(0, p.hp / p.maxHp)), 5);
    ctx.fillStyle = '#1b2030'; ctx.fillRect(6, PLAY_H + 20, 86, 4);
    const lowChi = p.chi < 10;
    ctx.fillStyle = lowChi ? (((world.tick >> 4) & 1) ? '#326080' : '#244864') : '#38b8ff';
    ctx.fillRect(6, PLAY_H + 20, Math.round(86 * Math.max(0, p.chi / p.maxChi)), 4);
    // 10-Chi tactical dodge threshold tick
    const dodgeTickX = 6 + Math.round(86 * Math.min(1, 10 / Math.max(1, p.maxChi)));
    ctx.fillStyle = lowChi ? '#ff7088' : '#e8f8ff';
    ctx.fillRect(dodgeTickX, PLAY_H + 19, 1, 6);

    drawText(ctx, 102, PLAY_H + 4, p.ult >= p.maxUlt ? 'ULT READY!' : 'ULT ' + Math.round(p.ult) + '%', p.ult >= p.maxUlt ? '#ffea70' : '#a8b8d0');
    ctx.fillStyle = '#1b2030'; ctx.fillRect(102, PLAY_H + 13, 66, 4);
    ctx.fillStyle = p.ult >= p.maxUlt ? '#ffea70' : '#b850f0';
    ctx.fillRect(102, PLAY_H + 13, Math.round(66 * Math.max(0, p.ult / p.maxUlt)), 4);
    const flk = p.flasks !== undefined ? p.flasks : 0;
    const mflk = p.maxFlasks !== undefined ? p.maxFlasks : 2;
    drawShrineIcon(ctx, 'flask', 102, PLAY_H + 19, flk > 0 ? '#68e888' : '#a84452', flk > 0 ? '#d8ffe4' : '#e88894');
    drawText(ctx, 111, PLAY_H + 19, flk + '/' + mflk + ' [I]', flk > 0 ? '#88ff98' : '#ff6868');

    if (o.rightTop) drawText(ctx, 178, PLAY_H + 4, o.rightTop, o.rightTopColor || '#7ce8ff');
    if (o.rightBot) drawText(ctx, 178, PLAY_H + 14, o.rightBot, o.rightBotColor || '#c8d4e8');
    if (p.comboCount > 1) {
      const cTxt = p.comboCount + ' HIT!';
      drawText(ctx, W - 6 - cTxt.length * 6, PLAY_H + 14, cTxt, '#ffea70');
    }
  }

  function drawLowHpVignette(ctx, world, W, PLAY_H) {
    const p = world.player;
    if (!p || p.state === 'dead' || p.hp <= 0 || p.hp > p.maxHp * 0.30) return;
    const pulse = 0.14 + 0.08 * Math.sin(world.tick * 0.16);
    ctx.save();
    ctx.strokeStyle = 'rgba(220, 28, 48, ' + pulse.toFixed(3) + ')';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, W - 6, PLAY_H - 6);
    ctx.restore();
  }

  function drawBonfireProp(ctx, vfxData, bx, by, lit, tick, canUpgrade) {
    // Stepped stone brazier base
    ctx.fillStyle = '#1b1826'; ctx.fillRect(bx - 12, by - 3, 24, 4);
    ctx.fillStyle = '#332d44'; ctx.fillRect(bx - 9, by - 6, 18, 3);
    ctx.fillStyle = '#4c4464'; ctx.fillRect(bx - 6, by - 7, 12, 1);
    // Coiled iron sword silhouette embedded in embers
    ctx.fillStyle = '#6c768e'; ctx.fillRect(bx - 1, by - 22, 2, 15);
    ctx.fillStyle = '#9aa6c0'; ctx.fillRect(bx - 5, by - 18, 10, 2);
    ctx.fillStyle = '#c8d2e8'; ctx.fillRect(bx - 1, by - 24, 2, 2);
    // Living bonfire flame (gold when lit, spectral cyan ember when unlit)
    drawVfxSprite(ctx, vfxData, ((tick >> 3) & 1) ? 'ground_flame_1' : 'ground_flame_0', lit ? 'GOLD' : 'CYAN', bx, by - 10, false, lit ? 0.52 : 0.36, lit ? 0.52 : 0.36);
    // Golden rising ember cue when player holds enough Souls to level up!
    if (canUpgrade && ((tick >> 3) & 1)) {
      ctx.fillStyle = '#ffea70';
      ctx.fillRect(bx - 1, by - 28 - ((tick >> 2) % 5), 2, 2);
    }
  }

  /* ==========================================================================
   * 16-BIT DIEGETIC BONFIRE SHRINE (ZERO OFFICEWARE, ZERO RECTANGULAR BOXES)
   * ========================================================================== */
  const SHRINE_ICONS = {
    heart: [
      '0110110',
      '1211111',
      '1111111',
      '1111111',
      '0111110',
      '0011100',
      '0001000'
    ],
    blade: [
      '0000021',
      '0000210',
      '0002100',
      '0111000',
      '0011000',
      '0100100',
      '1000000'
    ],
    flame: [
      '0001000',
      '0011000',
      '0012100',
      '0112110',
      '0122210',
      '0112110',
      '0011100'
    ],
    flask: [
      '0011100',
      '0001000',
      '0011100',
      '0121110',
      '1121111',
      '1111111',
      '0111110'
    ],
    flow: [
      '0011110',
      '0122001',
      '1200011',
      '0012210',
      '1100021',
      '1002210',
      '0111100'
    ],
    soul: [
      '0001000',
      '0012100',
      '0122110',
      '1121111',
      '0111110',
      '0011100',
      '0001000'
    ],
    art: [
      '0001000',
      '0012100',
      '0121110',
      '1212111',
      '0111110',
      '0011100',
      '0001000'
    ],
    ult: [
      '1001001',
      '1102011',
      '1212111',
      '1111111',
      '0111110',
      '0122210',
      '0011100'
    ],
    close: [
      '1100011',
      '0110110',
      '0011100',
      '0001000',
      '0011100',
      '0110110',
      '1100011'
    ]
  };

  function drawShrineIcon(ctx, kind, x, y, col, hiCol) {
    const bmp = SHRINE_ICONS[kind] || SHRINE_ICONS.art;
    ctx.fillStyle = '#07050c';
    for (let r = 0; r < bmp.length; r++) {
      for (let c = 0; c < bmp[r].length; c++) {
        if (bmp[r][c] !== '0') ctx.fillRect(x + c + 1, y + r + 1, 1, 1);
      }
    }
    for (let r = 0; r < bmp.length; r++) {
      for (let c = 0; c < bmp[r].length; c++) {
        const ch = bmp[r][c];
        if (ch === '1') { ctx.fillStyle = col; ctx.fillRect(x + c, y + r, 1, 1); }
        else if (ch === '2') { ctx.fillStyle = hiCol || '#ffffff'; ctx.fillRect(x + c, y + r, 1, 1); }
      }
    }
  }

  function drawBonfireShrine(ctx, world, fighter, charId, assets, ui) {
    const p = world.player;
    const t = ui.tick || 0;
    ui.hitRects = [];

    // 1. Atmospheric nocturnal sanctuary veil (zero rectangular UI boxes!)
    ctx.fillStyle = 'rgba(7, 5, 14, 0.88)';
    ctx.fillRect(0, 0, 320, 200);

    // Warm radial firelight wash radiating from the bonfire hearth
    const pulse = Math.sin(t * 0.12) * 3;
    const glow = ctx.createRadialGradient(54, 96, 6, 54, 96, 98 + pulse);
    glow.addColorStop(0, 'rgba(255, 168, 56, 0.24)');
    glow.addColorStop(0.5, 'rgba(180, 72, 32, 0.10)');
    glow.addColorStop(1, 'rgba(7, 5, 14, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 200, 200);

    // Drifting sanctuary embers
    if (!ui.embers) {
      ui.embers = [];
      for (let i = 0; i < 22; i++) {
        ui.embers.push({ x: 8 + (i * 19) % 304, y: 10 + (i * 29) % 184, vy: 0.22 + (i % 3) * 0.11, ph: i * 0.7 });
      }
    }
    for (const em of ui.embers) {
      em.y -= em.vy;
      if (em.y < 6) { em.y = 194; em.x = 8 + Math.floor(Math.random() * 304); }
      const ex = Math.round(em.x + Math.sin(t * 0.06 + em.ph) * 2.5);
      const ey = Math.round(em.y);
      ctx.fillStyle = ((t + Math.floor(em.ph * 10)) & 4) ? '#ffea70' : '#ff7830';
      ctx.fillRect(ex, ey, 1, 1);
    }

    // 2. Open Top Header (floating directly on the sanctuary veil)
    drawVfxSprite(ctx, assets.VFX_DATA, ((t >> 3) & 1) ? 'ground_flame_1' : 'ground_flame_0', 'GOLD', 16, 15, false, 0.34, 0.34);
    drawText(ctx, 28, 11, fighter.name, fighter.accent);

    // Soul orb icon + count
    const soulStr = String(p.souls || 0);
    const soulX = 286 - soulStr.length * 6;
    drawShrineIcon(ctx, 'soul', soulX - 11, 11, '#48d4ff', '#e0ffff');
    drawText(ctx, soulX, 11, soulStr, '#88ff98');

    // Minimal clickable X close icon (no box!)
    drawShrineIcon(ctx, 'close', 301, 11, '#d87888', '#ffb8c4');
    ui.hitRects.push({ kind: 'close', x: 296, y: 6, w: 18, h: 18 });

    // Thin tapered ember hairline under header
    const divGrad = ctx.createLinearGradient(10, 0, 310, 0);
    divGrad.addColorStop(0, 'rgba(255, 184, 72, 0.05)');
    divGrad.addColorStop(0.25, 'rgba(255, 184, 72, 0.55)');
    divGrad.addColorStop(0.75, 'rgba(255, 184, 72, 0.45)');
    divGrad.addColorStop(1, 'rgba(255, 184, 72, 0.05)');
    ctx.fillStyle = divGrad;
    ctx.fillRect(10, 24, 300, 1);

    // 3. Left Sanctuary Hearth & Locked Hero (no card box, no hero-swap!)
    // Organic stepped stone dais silhouette
    ctx.fillStyle = '#241e32';
    ctx.fillRect(16, 116, 84, 4);
    ctx.fillStyle = '#362e48';
    ctx.fillRect(22, 113, 72, 3);
    ctx.fillStyle = '#4e4466';
    ctx.fillRect(28, 112, 60, 1);
    ctx.fillStyle = '#181324';
    ctx.fillRect(10, 120, 96, 3);

    // Flickering pixel bonfire beside fighter + live animated Hero sprite
    drawBonfireProp(ctx, assets.VFX_DATA, 32, 113, true, t, false);
    const demoP = {
      x: 68, y: 113 - ((t >> 5) & 1), z: 0, face: 1, state: 'idle',
      anim: null,
      fIdx: 0,
      flash: ui.flashT > 10 ? 1 : 0,
      invuln: 0
    };
    drawPlayer(ctx, demoP, fighter, charId, assets.charPal16, 0, 0, t, false);

    if (ui.flashT > 0) {
      drawVfxSprite(ctx, assets.VFX_DATA, ((t >> 1) & 1) ? 'ground_flame_1' : 'ground_flame_0', 'CYAN', 68, 96, false, 0.55, 0.55);
    }

    // Compact icon-driven stat readout under the hearth (icons instead of words!)
    const selRow = (ui.rows && ui.rows[ui.cursor]) || null;
    const strLv = (world.stats && world.stats.str) ? world.stats.str : 1;
    const flowLv = (world.stats && world.stats.flow) ? world.stats.flow : 1;
    const strPct = Math.round((1 + (strLv - 1) * 0.15) * 100);
    const nextStrPct = Math.round((1 + strLv * 0.15) * 100);
    const flowNow = Math.min(7.0, 1.6 + Math.max(0, flowLv - 1) * 0.45);
    const flowNext = Math.min(7.0, 1.6 + flowLv * 0.45);
    const hpSel = selRow && selRow.id === 'vit';
    const strSel = selRow && selRow.id === 'str';
    const chiSel = selRow && selRow.id === 'chi';
    const flowSel = selRow && selRow.id === 'flow';

    const statsList = [
      { icon: 'heart', col: '#ff5070', hi: '#ffb0c0', txt: hpSel ? (p.maxHp + '>' + (p.maxHp + 25)) : String(p.maxHp), txtCol: hpSel ? '#88ff98' : '#f0d8dc' },
      { icon: 'blade', col: '#ffea70', hi: '#ffffff', txt: strSel ? (strPct + '>' + nextStrPct + '%') : (strPct + '%'), txtCol: strSel ? '#88ff98' : '#ffea70' },
      { icon: 'flame', col: '#50d8ff', hi: '#e0ffff', txt: chiSel ? (p.maxChi + '>' + (p.maxChi + 15)) : String(p.maxChi), txtCol: chiSel ? '#7ce8ff' : '#a8dcff' },
      { icon: 'flow',  col: '#68f0c8', hi: '#e8fff8', txt: (flowSel && flowNext > flowNow) ? (flowNow.toFixed(1) + '>' + flowNext.toFixed(1) + '/S') : (flowNow.toFixed(1) + '/S'), txtCol: flowSel ? '#88ff98' : '#90f4d8' },
      { icon: 'flask', col: '#68e888', hi: '#d8ffe4', txt: p.flasks + '/' + p.maxFlasks, txtCol: '#88ff98' }
    ];
    for (let si = 0; si < statsList.length; si++) {
      const st = statsList[si];
      const sy = 126 + si * 12;
      drawShrineIcon(ctx, st.icon, 20, sy, st.col, st.hi);
      drawText(ctx, 31, sy, st.txt, st.txtCol);
    }

    // 4. Open Right Offering Column (x: 118..310 — zero boxes!)
    // Icon + underline tabs: BODY vs ARTS
    const tabs = [
      { idx: 0, icon: 'heart', iconCol: '#ff6880', label: 'BODY', x: 122, w: 86 },
      { idx: 1, icon: 'art',   iconCol: '#7ce8ff', label: 'ARTS', x: 218, w: 86 }
    ];
    for (const tb of tabs) {
      const act = ui.tab === tb.idx;
      drawShrineIcon(ctx, tb.icon, tb.x + 12, 33, act ? tb.iconCol : '#584e6e', act ? '#ffffff' : '#807698');
      drawText(ctx, tb.x + 24, 33, tb.label, act ? '#ffea70' : '#786e90');
      if (act) {
        ctx.fillStyle = '#ffb848';
        ctx.fillRect(tb.x + 8, 43, tb.w - 16, 2);
      } else {
        ctx.fillStyle = 'rgba(120, 110, 144, 0.25)';
        ctx.fillRect(tb.x + 12, 44, tb.w - 24, 1);
      }
      ui.hitRects.push({ kind: 'tab', idx: tb.idx, x: tb.x, y: 28, w: tb.w, h: 18 });
    }

    // Open offering rows (soft ember wash on selection, zero borders!)
    const rows = ui.rows || [];
    const rowH = rows.length <= 3 ? 36 : 28;
    const rowGap = rows.length <= 3 ? 5 : 3;
    const startY = 50;

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const ry = startY + i * (rowH + rowGap);
      const sel = ui.cursor === i;
      const afford = !r.maxed && (p.souls || 0) >= r.cost;
      const flash = ui.flashT > 0 && ui.flashRow === i;

      if (sel || flash) {
        const wash = ctx.createLinearGradient(114, 0, 312, 0);
        if (flash) {
          wash.addColorStop(0, 'rgba(255, 234, 112, 0.34)');
          wash.addColorStop(1, 'rgba(255, 184, 72, 0.04)');
        } else {
          wash.addColorStop(0, 'rgba(255, 176, 68, 0.20)');
          wash.addColorStop(0.7, 'rgba(140, 88, 190, 0.12)');
          wash.addColorStop(1, 'rgba(7, 5, 14, 0)');
        }
        ctx.fillStyle = wash;
        ctx.fillRect(114, ry, 198, rowH);
        // Subtle left ember accent bar (2px)
        ctx.fillStyle = flash ? '#fff4b0' : '#ffb848';
        ctx.fillRect(114, ry + 3, 2, rowH - 6);
      }
      ui.hitRects.push({ kind: 'row', idx: i, x: 114, y: ry, w: 198, h: rowH });

      // Animated pixel pointer on selected row
      if (sel) {
        const bob = (t >> 4) & 1;
        drawText(ctx, 119 + bob, ry + 5, '>', '#ffea70');
      }

      // Bespoke 7x7 Pixel Icon
      const iconCol = r.icon === 'heart' ? '#ff5070'
        : (r.icon === 'blade' ? '#ffea70'
        : (r.icon === 'flame' ? '#50d8ff'
        : (r.icon === 'flow' ? '#68f0c8'
        : (r.icon === 'ult' ? '#ff9838' : fighter.accent))));
      drawShrineIcon(ctx, r.icon, 128, ry + 5, iconCol, '#ffffff');

      // Short Name + Level (cleanly separated from pip gauge)
      const label = r.name.slice(0, 11) + ' L' + r.lv;
      drawText(ctx, 139, ry + 4, label, sel ? '#ffffff' : '#bcb4d0');

      // Tiered Segmented Ember Pip Gauge (6 compact pips; tier color shifts past L6/L12)
      const pipX = 234;
      const pipY = ry + 5;
      const tier = Math.floor((Math.max(1, r.lv) - 1) / 6);
      const filledPips = ((Math.max(1, r.lv) - 1) % 6) + 1;
      const pipCol = tier >= 2 ? '#ffea70' : (tier === 1 ? '#50d8ff' : (r.icon === 'flame' ? '#50d8ff' : (r.icon === 'flow' ? '#68f0c8' : '#ffb848')));
      for (let pk = 0; pk < 6; pk++) {
        const px = pipX + pk * 5;
        if (pk < filledPips) {
          ctx.fillStyle = pipCol;
          ctx.fillRect(px, pipY, 3, 5);
        } else if (sel && pk === filledPips && afford && ((t >> 3) & 1)) {
          ctx.fillStyle = '#88ff98';
          ctx.fillRect(px, pipY, 3, 5);
        } else {
          ctx.fillStyle = 'rgba(120, 108, 150, 0.28)';
          ctx.fillRect(px, pipY, 3, 5);
        }
      }

      // Cost right-aligned (or MAX when capped)
      const costStr = r.maxed ? 'MAX' : String(r.cost);
      const costX = 308 - costStr.length * 6;
      drawText(ctx, costX, ry + 4, costStr, r.maxed ? '#68f0c8' : (afford ? '#ffea70' : '#7a3e52'));

      // Line 2: Optional Skill Command Keybind + Before -> After outcome
      const line2Y = ry + (rowH >= 34 ? 19 : 16);
      let deltaX = 139;
      if (r.motionTxt) {
        const keyCol = r.icon === 'ult' ? '#ffaa48' : '#7ce8ff';
        drawText(ctx, deltaX, line2Y, r.motionTxt, keyCol);
        deltaX += r.motionTxt.length * 6 + 6;
      }
      const maxChars = Math.max(8, Math.floor((310 - deltaX) / 6));
      drawText(ctx, deltaX, line2Y, r.deltaTxt.slice(0, maxChars), r.maxed ? '#68f0c8' : ((sel && afford) ? '#88ff98' : '#8894b0'));
    }

    // Floating borderless feedback toast (sits cleanly below 4-row ARTS list at y=176)
    if (ui.msgT > 0 && ui.msg) {
      const mx = Math.round((320 - ui.msg.length * 6) / 2);
      drawText(ctx, mx, 176, ui.msg, ui.msgColor || '#ffea70');
    }
    // Subtle diegetic control cues at bottom edge
    drawText(ctx, 32, 189, 'A/D TAB   W/S SEL   J BUY   E EXIT', '#6c6486');
  }

  function drawTitleOverlay(ctx, fighters, playableIds, assets, ui) {
    const W = 320, H = 200;
    const t = ui.tick || 0;
    ui.hitRects = [];

    // Open nocturnal vignette over live Ashen Alley panorama (zero officeware boxes!)
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, 'rgba(6, 5, 14, 0.86)');
    bg.addColorStop(0.55, 'rgba(12, 9, 22, 0.78)');
    bg.addColorStop(1, 'rgba(5, 4, 12, 0.94)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Warm ember glow behind selected hero
    const selIdx = ui.charIdx || 0;
    const heroXs = [72, 160, 248];
    const hx = heroXs[selIdx] || 160;
    const glow = ctx.createRadialGradient(hx, 118, 4, hx, 118, 66);
    glow.addColorStop(0, 'rgba(255, 180, 68, 0.34)');
    glow.addColorStop(0.6, 'rgba(180, 72, 120, 0.12)');
    glow.addColorStop(1, 'rgba(8, 6, 16, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 50, W, 130);

    // Title crest
    drawText(ctx, 114, 14, 'S O U L   F I S T', '#ffea70');
    drawText(ctx, 74, 27, 'STAGE 1: ASHEN SLUMS & PAGODA', '#7ce8ff');
    ctx.fillStyle = 'rgba(255, 184, 72, 0.45)';
    ctx.fillRect(58, 38, 204, 1);

    // Three live hero silhouettes standing on moonlit stone dais
    for (let i = 0; i < playableIds.length; i++) {
      const cid = playableIds[i];
      const f = fighters[cid];
      const cx = heroXs[i];
      const sel = i === selIdx;
      const save = ui.saves && ui.saves[cid];
      // Stone plinth
      ctx.fillStyle = sel ? '#3d3354' : '#211c30';
      ctx.fillRect(cx - 26, 126, 52, 4);
      if (sel) {
        ctx.fillStyle = '#ffb848';
        ctx.fillRect(cx - 22, 125, 44, 1);
      }
      const demoP = {
        x: cx, y: 125 - (sel ? ((t >> 4) & 1) : 0), z: 0, face: 1, state: 'idle',
        anim: null, fIdx: 0, flash: 0, invuln: 0
      };
      ctx.save();
      if (!sel) ctx.globalAlpha = 0.52;
      drawPlayer(ctx, demoP, f, cid, assets.charPal16, 0, 0, t, false);
      ctx.restore();

      const nX = Math.round(cx - f.name.length * 3);
      drawText(ctx, nX, 134, f.name, sel ? f.accent : '#787090');
      const slotTxt = save ? ('LV.' + (save.skillLv || 1) + ' Z' + ((save.zoneIdx || 0) + 1)) : 'NEW RUN';
      drawText(ctx, Math.round(cx - slotTxt.length * 3), 144, slotTxt, save ? (sel ? '#88ff98' : '#588868') : (sel ? '#c8c0dc' : '#5c5472'));
      ui.hitRects.push({ kind: 'hero', idx: i, x: cx - 36, y: 60, w: 72, h: 96 });
    }

    // Action prompt (continue or start)
    const curCid = playableIds[selIdx];
    const hasSave = !!(ui.saves && ui.saves[curCid]);
    const blink = ((t >> 4) & 1);
    const startTxt = hasSave ? '[ENTER] CONTINUE   [N] NEW RUN' : '[ENTER] BEGIN STAGE 1';
    drawText(ctx, Math.round((W - startTxt.length * 6) / 2), 166, startTxt, blink ? '#ffea70' : '#d8b858');
    ui.hitRects.push({ kind: 'start', x: 60, y: 162, w: 200, h: 16 });
    drawText(ctx, 44, 184, 'A/D CHOOSE HERO   HERO LOCKS PER SAVE', '#7c7498');
  }

  function drawVictoryOverlay(ctx, world, fighter, charId, assets, stats) {
    const W = 320, H = 200;
    const t = stats.tick || 0;
    ctx.fillStyle = 'rgba(6, 5, 14, 0.88)';
    ctx.fillRect(0, 0, W, H);
    const glow = ctx.createRadialGradient(160, 76, 8, 160, 76, 95);
    glow.addColorStop(0, 'rgba(255, 214, 96, 0.30)');
    glow.addColorStop(1, 'rgba(6, 5, 14, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    drawText(ctx, 88, 18, 'STAGE 1 CLEARED!', '#ffea70');
    drawText(ctx, 64, 31, 'KAZUCHI, THUNDER-DRUMMER VANQUISHED', '#7ce8ff');
    ctx.fillStyle = 'rgba(255, 234, 112, 0.45)';
    ctx.fillRect(54, 42, 212, 1);

    // Hero standing victorious on left dais
    ctx.fillStyle = '#362e48'; ctx.fillRect(52, 116, 56, 4);
    drawBonfireProp(ctx, assets.VFX_DATA, 64, 116, true, t, false);
    drawPlayer(ctx, { x: 88, y: 115 - ((t >> 5) & 1), z: 0, face: 1, state: 'idle', anim: null, fIdx: 0, flash: 0, invuln: 0 }, fighter, charId, assets.charPal16, 0, 0, t, false);

    // Run stats column (right side, open layout)
    const sec = Math.floor((stats.runFrames || 0) / 60);
    const mm = String(Math.floor(sec / 60)).padStart(2, '0');
    const ss = String(sec % 60).padStart(2, '0');
    const lines = [
      ['HERO', fighter.name, fighter.accent],
      ['LEVEL', 'LV.' + (world.skillLv || 1), '#ffea70'],
      ['TIME', mm + ':' + ss, '#d8e4f8'],
      ['DEATHS', String(stats.deaths || 0), (stats.deaths || 0) === 0 ? '#88ff98' : '#ff8898'],
      ['SOULS', String(world.player.souls || 0), '#7ce8ff']
    ];
    for (let i = 0; i < lines.length; i++) {
      const ly = 58 + i * 16;
      drawText(ctx, 136, ly, lines[i][0], '#8e86a8');
      drawText(ctx, 198, ly, lines[i][1], lines[i][2]);
    }
    const prompt = '[ENTER] PLAY AGAIN   [T] TITLE';
    drawText(ctx, Math.round((W - prompt.length * 6) / 2), 166, prompt, ((t >> 4) & 1) ? '#ffea70' : '#d8b858');
  }

  const api = {
    FLASH_PAL,
    FONT5X7,
    getSpriteCanvas,
    drawVfxSprite,
    drawText,
    loadCoreAssets,
    drawChasmFallSprite,
    drawPlayer,
    drawDeathOverlay,
    drawGroundEffects,
    drawForegroundFX,
    drawBottomHud,
    drawLowHpVignette,
    drawBonfireProp,
    drawBonfireShrine,
    drawTitleOverlay,
    drawVictoryOverlay
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.SoulfistRenderer = api;
})(typeof window !== 'undefined' ? window : globalThis);
