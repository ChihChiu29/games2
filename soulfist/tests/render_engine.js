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

  function drawPlayer(ctx, player, fighter, charId, charPal16, ox, oy, tick, showHitboxes) {
    let frame = fighter.idleFrame();
    if (player.state === 'fall') {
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
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(px - 10, py - 2, 20, 4);
    }
    if (frame && frame.rows) {
      const pal = player.flash > 0 ? FLASH_PAL : charPal16[charId];
      const flip = player.face < 0;
      const sc = getSpriteCanvas(frame.rows, pal, flip, 'P_' + charId + (player.flash > 0 ? 'W' : ''));
      const ax = flip ? (sc.width - (frame.anchor_x || Math.floor(sc.width / 2))) : (frame.anchor_x || Math.floor(sc.width / 2));
      if (player.state === 'fall') {
        const drop = Math.max(0, -player.z);
        const scale = Math.max(0.42, 1.0 - drop * 0.0085);
        const angle = (tick * 0.28) * (player.face >= 0 ? 1 : -1);
        ctx.save();
        ctx.globalAlpha = Math.max(0.25, 1.0 - drop * 0.011);
        ctx.translate(Math.round(px), Math.round(py - sc.height * 0.5 + drop));
        ctx.rotate(angle);
        ctx.scale(scale, scale);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(sc, -Math.round(sc.width / 2), -Math.round(sc.height / 2));
        ctx.restore();
      } else {
        if (player.state === 'dodge') ctx.globalAlpha = 0.65;
        ctx.drawImage(sc, Math.round(px - ax), Math.round(py - sc.height - player.z));
        ctx.globalAlpha = 1;
      }
    }
    if (showHitboxes && player.state !== 'fall') {
      ctx.strokeStyle = '#60ff90';
      ctx.strokeRect(px - player.radius, py - 6, player.radius * 2, 10);
    }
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
        drawVfxSprite(ctx, vfxData, pSpr, p.pal || 'CYAN', px, py, p.vx < 0, 0.85, 0.85);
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
    ctx.fillStyle = '#e03848'; ctx.fillRect(6, PLAY_H + 13, Math.round(86 * Math.max(0, p.hp / p.maxHp)), 5);
    ctx.fillStyle = '#1b2030'; ctx.fillRect(6, PLAY_H + 20, 86, 4);
    ctx.fillStyle = '#38b8ff'; ctx.fillRect(6, PLAY_H + 20, Math.round(86 * Math.max(0, p.chi / p.maxChi)), 4);

    drawText(ctx, 102, PLAY_H + 4, p.ult >= p.maxUlt ? 'ULT READY!' : 'ULT ' + Math.round(p.ult) + '%', p.ult >= p.maxUlt ? '#ffea70' : '#a8b8d0');
    ctx.fillStyle = '#1b2030'; ctx.fillRect(102, PLAY_H + 13, 66, 5);
    ctx.fillStyle = p.ult >= p.maxUlt ? '#ffea70' : '#b850f0';
    ctx.fillRect(102, PLAY_H + 13, Math.round(66 * Math.max(0, p.ult / p.maxUlt)), 5);

    if (o.rightTop) drawText(ctx, 180, PLAY_H + 4, o.rightTop, o.rightTopColor || '#7ce8ff');
    if (o.rightBot) drawText(ctx, 180, PLAY_H + 14, o.rightBot, o.rightBotColor || '#c8d4e8');
    if (p.comboCount > 1) drawText(ctx, 254, PLAY_H + 14, p.comboCount + ' HIT!', '#ffea70');
  }

  const api = {
    FLASH_PAL,
    FONT5X7,
    getSpriteCanvas,
    drawVfxSprite,
    drawText,
    loadCoreAssets,
    drawPlayer,
    drawGroundEffects,
    drawForegroundFX,
    drawBottomHud
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.SoulfistRenderer = api;
})(typeof window !== 'undefined' ? window : globalThis);
