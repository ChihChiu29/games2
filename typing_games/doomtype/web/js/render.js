import { ARENA_W, ARENA_H } from "./game.js";

export const CANVAS_W = 1280;
export const CANVAS_H = 720;
const SIDEBAR_X = ARENA_W;
const SIDEBAR_W = CANVAS_W - ARENA_W; // 420
const TYPING_Y = ARENA_H;
const TYPING_H = CANVAS_H - ARENA_H;  // 140

const SPRITE_NAMES = [
  "slayer", "imp", "pinky", "shield_trooper", "cacodemon",
  "revenant", "mancubus", "shambler", "cyberdemon", "medkit",
];

export class SpriteBank {
  constructor() {
    this.images = {};
    this.flashCache = {};
    for (const name of SPRITE_NAMES) {
      const img = new Image();
      img.src = `assets/sprites/${name}.png`;
      this.images[name] = img;
    }
  }

  get(name) {
    const img = this.images[name];
    return img && img.complete && img.naturalWidth > 0 ? img : null;
  }

  /** Returns a cached crisp white-silhouette canvas for hit-flash (no ugly white squares!) */
  getFlash(name) {
    if (this.flashCache[name]) return this.flashCache[name];
    const img = this.get(name);
    if (!img || typeof document === "undefined") return null;
    const c = document.createElement("canvas");
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const g = c.getContext("2d");
    g.drawImage(img, 0, 0);
    g.globalCompositeOperation = "source-in";
    g.fillStyle = "#ffffff";
    g.fillRect(0, 0, c.width, c.height);
    this.flashCache[name] = c;
    return c;
  }
}

export class DoomRenderer {
  constructor(canvas, sprites, audio) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.sprites = sprites;
    this.audio = audio;
    this.clickZones = [];
    this.floorCanvas = this.buildHellstoneFloor();
  }

  /** Pre-render rich tiled hellstone floor + center rune pad + edge vignette */
  buildHellstoneFloor() {
    if (typeof document === "undefined") return null;
    const c = document.createElement("canvas");
    c.width = ARENA_W;
    c.height = ARENA_H;
    const g = c.getContext("2d");

    // Base dark basalt fill
    g.fillStyle = "#160f13";
    g.fillRect(0, 0, ARENA_W, ARENA_H);

    // Deterministic stone tile shading + subtle cracks
    const tile = 44;
    let seed = 1337;
    const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

    for (let y = 0; y < ARENA_H; y += tile) {
      for (let x = 0; x < ARENA_W; x += tile) {
        const shade = Math.floor(rand() * 14);
        g.fillStyle = `rgb(${21 + shade}, ${14 + Math.floor(shade * 0.7)}, ${18 + Math.floor(shade * 0.85)})`;
        g.fillRect(x + 1, y + 1, tile - 2, tile - 2);
        // Subtle bevel highlight
        g.fillStyle = "rgba(255, 180, 160, 0.03)";
        g.fillRect(x + 1, y + 1, tile - 2, 2);
        if (rand() < 0.22) {
          g.strokeStyle = "rgba(0,0,0,0.45)";
          g.lineWidth = 1;
          g.beginPath();
          g.moveTo(x + 6 + rand() * 20, y + 6 + rand() * 16);
          g.lineTo(x + 14 + rand() * 22, y + 18 + rand() * 20);
          g.stroke();
        }
      }
    }

    // Center glowing crimson defense pad & concentric runes
    const cx = ARENA_W / 2;
    const cy = ARENA_H / 2;
    const padGrad = g.createRadialGradient(cx, cy, 8, cx, cy, 74);
    padGrad.addColorStop(0, "rgba(220, 38, 38, 0.22)");
    padGrad.addColorStop(0.65, "rgba(127, 29, 29, 0.10)");
    padGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
    g.fillStyle = padGrad;
    g.beginPath(); g.arc(cx, cy, 74, 0, Math.PI * 2); g.fill();

    g.strokeStyle = "rgba(220, 38, 38, 0.42)";
    g.lineWidth = 2;
    g.beginPath(); g.arc(cx, cy, 52, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = "rgba(249, 115, 22, 0.25)";
    g.lineWidth = 1;
    g.beginPath(); g.arc(cx, cy, 62, 0, Math.PI * 2); g.stroke();

    // Subtle 8-point compass ticks on defense pad
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * 46, cy + Math.sin(a) * 46);
      g.lineTo(cx + Math.cos(a) * 62, cy + Math.sin(a) * 62);
      g.stroke();
    }

    // Dark atmospheric edge vignette
    const vig = g.createRadialGradient(cx, cy, 200, cx, cy, 520);
    vig.addColorStop(0, "rgba(0,0,0,0)");
    vig.addColorStop(1, "rgba(0,0,0,0.58)");
    g.fillStyle = vig;
    g.fillRect(0, 0, ARENA_W, ARENA_H);

    return c;
  }

  render(game, nowMs) {
    const ctx = this.ctx;
    this.clickZones = [];
    ctx.imageSmoothingEnabled = false;

    ctx.fillStyle = "#0f0b0d";
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    if (game.state === "TITLE") {
      this.renderTitle(ctx, nowMs);
      return;
    }

    this.renderArena(ctx, game, nowMs);
    this.renderSidebar(ctx, game, nowMs);
    this.renderTypingBar(ctx, game, nowMs);

    if (game.state === "LEVELUP") {
      this.renderLevelUpModal(ctx, game);
    } else if (game.state === "GAMEOVER") {
      this.renderGameOverModal(ctx, game);
    }
  }

  renderTitle(ctx, nowMs) {
    const grad = ctx.createRadialGradient(CANVAS_W / 2, CANVAS_H / 2, 60, CANVAS_W / 2, CANVAS_H / 2, 660);
    grad.addColorStop(0, "#331115");
    grad.addColorStop(1, "#080507");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    ctx.strokeStyle = "#dc2626";
    ctx.lineWidth = 4;
    ctx.strokeRect(48, 36, CANVAS_W - 96, CANVAS_H - 72);
    ctx.strokeStyle = "rgba(250, 204, 21, 0.25)";
    ctx.lineWidth = 1;
    ctx.strokeRect(56, 44, CANVAS_W - 112, CANVAS_H - 88);

    // Showcase sprites flanking the title (symmetrical 4 corners!)
    const slayerImg = this.sprites.get("slayer");
    const cyberImg = this.sprites.get("cyberdemon");
    const cacoImg = this.sprites.get("cacodemon");
    const trooperImg = this.sprites.get("shield_trooper");
    if (slayerImg) ctx.drawImage(slayerImg, 118, 118, 144, 144);
    if (cyberImg) ctx.drawImage(cyberImg, CANVAS_W - 280, 108, 168, 168);
    if (cacoImg) ctx.drawImage(cacoImg, 138, 430 + Math.sin(nowMs / 320) * 8, 96, 96);
    if (trooperImg) ctx.drawImage(trooperImg, CANVAS_W - 242, 424, 104, 104);

    // Hellfire glow on DOOMTYPE logo
    ctx.save();
    ctx.textAlign = "center";
    ctx.font = "bold 76px monospace";
    ctx.shadowColor = "#ef4444";
    ctx.shadowBlur = 22;
    ctx.fillStyle = "#7f1d1d";
    ctx.fillText("DOOMTYPE", CANVAS_W / 2 + 4, 169);
    ctx.fillStyle = "#ef4444";
    ctx.fillText("DOOMTYPE", CANVAS_W / 2, 165);
    ctx.restore();

    ctx.textAlign = "center";
    ctx.font = "bold 20px monospace";
    ctx.fillStyle = "#fbbf24";
    ctx.fillText("DOOM / QUAKE PIXEL-ART NON-STOP TYPING SURVIVOR", CANVAS_W / 2, 206);

    // Punchy highlighted rule panel
    const px = 270, py = 250, pw = 740, ph = 248;
    ctx.fillStyle = "rgba(18, 11, 16, 0.85)";
    ctx.fillRect(px, py, pw, ph);
    ctx.strokeStyle = "#4c1d24";
    ctx.lineWidth = 2;
    ctx.strokeRect(px, py, pw, ph);

    ctx.textAlign = "left";
    ctx.font = "bold 17px monospace";
    ctx.fillStyle = "#38bdf8";
    ctx.fillText("HEATED NON-STOP STREAM TYPING", px + 24, py + 34);

    const rules = [
      ["AUTO-FIRE", "#4ade80", "All loaded guns auto-fire at demons like a survivor game!"],
      ["TYPE LOAD", "#fde047", "Type continuous letters (NO spaces!) to RELOAD empty mags."],
      ["ANY ORDER", "#fb923c", "2-3 word guns reload in ANY order; partials stay kept."],
      ["RANDOMIZE", "#38bdf8", "Every new run rolls fresh words from 9,275 English words!"],
      ["[TAB] UP",  "#f87171", "Manual blinking Level-Up: draft mutated guns or global stats."],
      ["COUNTERS",  "#c4b5fd", "Plasma melts Blue Shields (2.6x); Railgun pierces Armor!"],
    ];
    rules.forEach(([badge, col, desc], i) => {
      const ry = py + 68 + i * 30;
      ctx.fillStyle = "#261a26";
      ctx.fillRect(px + 24, ry - 15, 96, 21);
      ctx.font = "bold 13px monospace";
      ctx.fillStyle = col;
      ctx.fillText(badge, px + 32, ry);
      ctx.font = "15px monospace";
      ctx.fillStyle = "#e2e8f0";
      ctx.fillText(desc, px + 132, ry);
    });

    const pulse = Math.sin(nowMs / 250) > 0;
    ctx.textAlign = "center";
    ctx.font = "bold 26px monospace";
    ctx.fillStyle = pulse ? "#fde047" : "#f97316";
    ctx.fillText(">>> PRESS ENTER, SPACE, OR CLICK TO RIP AND TEAR <<<", CANVAS_W / 2, 578);

    ctx.font = "14px monospace";
    ctx.fillStyle = "#94a3b8";
    ctx.fillText("DOOM MP3 Soundtrack  |  Classic DOOM II SFX  |  13 Iconic DOOM & Quake Guns", CANVAS_W / 2, 636);
    ctx.textAlign = "left";

    this.clickZones.push({ x: 0, y: 0, w: CANVAS_W, h: CANVAS_H, action: "start" });
  }

  renderArena(ctx, game, nowMs) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, ARENA_W, ARENA_H);
    ctx.clip();

    if (game.shake > 0.1) {
      ctx.translate((Math.random() - 0.5) * game.shake * 2, (Math.random() - 0.5) * game.shake * 2);
    }

    // 1. Pre-rendered Hellstone Floor
    if (this.floorCanvas) {
      ctx.drawImage(this.floorCanvas, 0, 0);
    } else {
      ctx.fillStyle = "#160f13";
      ctx.fillRect(0, 0, ARENA_W, ARENA_H);
    }

    // 2. Persistent Blood Splatters & Blast Scorch Decals
    for (const d of game.decals) {
      ctx.save();
      ctx.globalAlpha = d.alpha;
      ctx.fillStyle = d.kind === "scorch" ? "#090608" : "#5c0d14";
      ctx.beginPath();
      ctx.ellipse(d.x, d.y, d.r, d.r * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
      if (d.kind === "blood") {
        ctx.fillStyle = "#7f1d1d";
        ctx.beginPath();
        ctx.arc(d.x + d.r * 0.45, d.y - d.r * 0.2, d.r * 0.35, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 3. Expanding explosion / shield rings
    for (const r of game.rings) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, r.life / r.maxLife);
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 4. Beams (Railgun / Thunderbolt / BFG lightning tendrils)
    for (const b of game.beams) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, b.life / b.maxLife);
      ctx.strokeStyle = b.color;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1);
      ctx.lineTo(b.x2, b.y2);
      ctx.stroke();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    // 5. Medkits
    for (const m of game.medkits) {
      const spr = this.sprites.get("medkit");
      const bob = Math.sin(nowMs / 140) * 3;
      ctx.fillStyle = "rgba(0,0,0,0.45)";
      ctx.beginPath();
      ctx.ellipse(m.x, m.y + 11, 11, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      if (spr) {
        ctx.drawImage(spr, Math.round(m.x - 14), Math.round(m.y - 14 + bob), 28, 28);
      } else {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(m.x - 10, m.y - 8 + bob, 20, 16);
      }
    }

    // 6. Subtle pulsing target-lock reticle on primary target
    const ptgt = game.primaryTarget;
    if (ptgt && ptgt.hp > 0) {
      const rad = ptgt.def.size * 0.62 + Math.sin(nowMs / 120) * 3;
      ctx.save();
      ctx.strokeStyle = "rgba(250, 204, 21, 0.7)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(ptgt.x, ptgt.y, rad, 0, Math.PI * 2);
      ctx.stroke();
      // 4 crosshair ticks
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        ctx.beginPath();
        ctx.moveTo(ptgt.x + Math.cos(a) * (rad - 4), ptgt.y + Math.sin(a) * (rad - 4));
        ctx.lineTo(ptgt.x + Math.cos(a) * (rad + 6), ptgt.y + Math.sin(a) * (rad + 6));
        ctx.stroke();
      }
      ctx.restore();
    }

    // 7. Enemies (ground shadow + walk/hover bob + facing flip + silhouette hit-flash!)
    for (const e of game.enemies) {
      const spr = this.sprites.get(e.def.sprite);
      const sz = e.def.size;
      const isHover = e.def.id === "cacodemon";
      const bob = isHover
        ? Math.sin(nowMs / 180 + (e.bobPhase || 0)) * 4.5
        : Math.abs(Math.sin(nowMs / 140 + (e.bobPhase || 0))) * -2.5;
      const faceLeft = e.x > game.player.x;

      // Ground shadow
      ctx.fillStyle = "rgba(0,0,0,0.48)";
      ctx.beginPath();
      ctx.ellipse(e.x, e.y + sz * 0.44, sz * 0.36, sz * 0.14, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(Math.round(e.x), Math.round(e.y + bob));
      if (faceLeft) ctx.scale(-1, 1);

      if (spr) {
        ctx.drawImage(spr, Math.round(-sz / 2), Math.round(-sz / 2), sz, sz);
        if (e.hitFlash > 0) {
          const flashSpr = this.sprites.getFlash(e.def.sprite);
          if (flashSpr) {
            ctx.globalAlpha = 0.78;
            ctx.drawImage(flashSpr, Math.round(-sz / 2), Math.round(-sz / 2), sz, sz);
            ctx.globalAlpha = 1;
          }
        }
      } else {
        ctx.fillStyle = e.hitFlash > 0 ? "#ffffff" : (e.def.boss ? "#dc2626" : "#f97316");
        ctx.fillRect(-sz / 2, -sz / 2, sz, sz);
      }
      ctx.restore();

      // Shield bubble aura around shielded enemies
      if (e.shield > 0) {
        ctx.strokeStyle = "rgba(56, 189, 248, 0.85)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(e.x, e.y + bob, sz * 0.56, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Health & Shield mini-bars
      const bw = Math.max(28, sz * 0.85);
      const bx = e.x - bw / 2;
      const by = e.y - sz / 2 - 11 + bob;
      ctx.fillStyle = "#090608";
      ctx.fillRect(bx - 1, by - 1, bw + 2, 7);
      ctx.fillStyle = e.burnTimer > 0 ? "#fb923c" : "#ef4444";
      ctx.fillRect(bx, by, bw * Math.max(0, e.hp / e.maxHp), 5);
      if (e.maxShield > 0 && e.shield > 0) {
        ctx.fillStyle = "#38bdf8";
        ctx.fillRect(bx, by - 4, bw * Math.max(0, e.shield / e.maxShield), 3);
      }
    }

    // 8. Slayer at center (ground shadow + facing flip + recoil kick + jagged muzzle flash!)
    const cx = game.player.x;
    const cy = game.player.y;
    const rx = -Math.cos(game.player.aimAngle) * (game.player.recoil || 0);
    const ry = -Math.sin(game.player.aimAngle) * (game.player.recoil || 0);

    ctx.fillStyle = "rgba(0,0,0,0.55)";
    ctx.beginPath();
    ctx.ellipse(cx, cy + 22, 20, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    if (game.player.shield > 0) {
      ctx.strokeStyle = game.player.shieldCooldown > 0 ? "rgba(56,189,248,0.4)" : "rgba(56,189,248,0.85)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, 34, 0, Math.PI * 2);
      ctx.stroke();
    }

    const slayerImg = this.sprites.get("slayer");
    const slayerLeft = Math.cos(game.player.aimAngle) < 0;
    ctx.save();
    ctx.translate(Math.round(cx + rx), Math.round(cy + ry));
    if (slayerLeft) ctx.scale(-1, 1);
    if (slayerImg) {
      ctx.drawImage(slayerImg, -26, -26, 52, 52);
    } else {
      ctx.fillStyle = "#22c55e";
      ctx.fillRect(-16, -16, 32, 32);
    }
    ctx.restore();

    if (game.player.muzzleFlash > 0) {
      const a = game.player.aimAngle;
      const mx = cx + Math.cos(a) * 24;
      const my = cy + Math.sin(a) * 24;
      ctx.save();
      ctx.translate(mx, my);
      ctx.rotate(a);
      ctx.fillStyle = "#f97316";
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(22, 0);
      ctx.lineTo(0, 8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#fef08a";
      ctx.beginPath();
      ctx.moveTo(0, -4);
      ctx.lineTo(14, 0);
      ctx.lineTo(0, 4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 9. Distinct Projectiles with Directional Trails & Glow Halos
    for (const p of game.projectiles) {
      const ang = Math.atan2(p.vy, p.vx);
      ctx.save();
      if (p.style === "tracer" || p.style === "buck") {
        const len = p.style === "tracer" ? 16 : 10;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.style === "tracer" ? 3 : 3.5;
        ctx.beginPath();
        ctx.moveTo(p.x - Math.cos(ang) * len, p.y - Math.sin(ang) * len);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
      } else if (p.style === "plasma") {
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 12;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(p.x - Math.cos(ang) * 14, p.y - Math.sin(ang) * 14);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
        ctx.fillStyle = "#ffffff";
        ctx.beginPath(); ctx.arc(p.x, p.y, 3, 0, Math.PI * 2); ctx.fill();
      } else if (p.style === "rocket") {
        // Exhaust trail + warhead
        ctx.strokeStyle = "rgba(251, 146, 60, 0.7)";
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(p.x - Math.cos(ang) * 18, p.y - Math.sin(ang) * 18);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
        ctx.fillStyle = "#fde047";
        ctx.beginPath(); ctx.arc(p.x, p.y, p.radius * 0.75, 0, Math.PI * 2); ctx.fill();
      } else if (p.style === "flame") {
        // Flickering orange/yellow fire jet puff
        const flick = 0.85 + Math.sin(nowMs / 40 + p.x) * 0.25;
        ctx.shadowColor = "#f97316";
        ctx.shadowBlur = 10;
        ctx.fillStyle = "rgba(239, 68, 68, 0.85)";
        ctx.beginPath(); ctx.arc(p.x, p.y, p.radius * 1.35 * flick, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#fde047";
        ctx.beginPath(); ctx.arc(p.x, p.y, p.radius * 0.65 * flick, 0, Math.PI * 2); ctx.fill();
      } else if (p.style === "rail") {
        // Hyper-velocity violet/white railgun lance
        ctx.shadowColor = "#a78bfa";
        ctx.shadowBlur = 14;
        ctx.strokeStyle = "#a78bfa";
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(p.x - Math.cos(ang) * 34, p.y - Math.sin(ang) * 34);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 2;
        ctx.stroke();
      } else if (p.style === "bfg") {
        ctx.shadowColor = "#4ade80";
        ctx.shadowBlur = 20;
        ctx.fillStyle = "#22c55e";
        ctx.beginPath(); ctx.arc(p.x, p.y, p.radius + Math.sin(nowMs / 50) * 2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#dcfce7";
        ctx.beginPath(); ctx.arc(p.x, p.y, p.radius * 0.55, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 8;
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }

    // 10. Particles
    for (const pt of game.particles) {
      ctx.fillStyle = pt.color;
      ctx.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size);
    }

    // 11. Outlined Floating Combat Numbers
    ctx.textAlign = "center";
    for (const f of game.floats) {
      ctx.font = f.big ? "bold 18px monospace" : "bold 13px monospace";
      ctx.strokeStyle = "#000000";
      ctx.lineWidth = 3;
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.textAlign = "left";

    // 12. Player Hurt (Red) & Shield Absorb (Cyan) Edge Vignette Flashes
    if (game.hurtFlash > 0) {
      ctx.strokeStyle = `rgba(239, 68, 68, ${Math.min(0.85, game.hurtFlash * 2.5)})`;
      ctx.lineWidth = 18;
      ctx.strokeRect(0, 0, ARENA_W, ARENA_H);
    } else if (game.shieldFlash > 0) {
      ctx.strokeStyle = `rgba(56, 189, 248, ${Math.min(0.75, game.shieldFlash * 2.5)})`;
      ctx.lineWidth = 14;
      ctx.strokeRect(0, 0, ARENA_W, ARENA_H);
    }

    // Wave announcement banner
    if (game.bannerTimer > 0) {
      ctx.fillStyle = "rgba(127, 29, 29, 0.86)";
      ctx.fillRect(140, 24, ARENA_W - 280, 38);
      ctx.strokeStyle = "#facc15";
      ctx.lineWidth = 2;
      ctx.strokeRect(140, 24, ARENA_W - 280, 38);
      ctx.textAlign = "center";
      ctx.font = "bold 17px monospace";
      ctx.fillStyle = "#fde047";
      ctx.fillText(game.bannerText, ARENA_W / 2, 49);
      ctx.textAlign = "left";
    }

    ctx.restore();

    // Arena border
    ctx.strokeStyle = "#7f1d1d";
    ctx.lineWidth = 3;
    ctx.strokeRect(1.5, 1.5, ARENA_W - 3, ARENA_H - 3);
  }

  renderSidebar(ctx, game, nowMs) {
    ctx.fillStyle = "#141016";
    ctx.fillRect(SIDEBAR_X, 0, SIDEBAR_W, CANVAS_H);
    ctx.strokeStyle = "#3f2e3a";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(SIDEBAR_X, 0);
    ctx.lineTo(SIDEBAR_X, CANVAS_H);
    ctx.stroke();

    const sx = SIDEBAR_X + 16;
    const sw = SIDEBAR_W - 32;
    const mins = String(Math.floor(game.elapsed / 60)).padStart(2, "0");
    const secs = String(Math.floor(game.elapsed % 60)).padStart(2, "0");

    // Header
    ctx.fillStyle = "#991b1b";
    ctx.fillRect(sx, 10, sw, 28);
    ctx.font = "bold 15px monospace";
    ctx.fillStyle = "#ffffff";
    ctx.fillText(`DOOM SLAYER  W${game.wave}`, sx + 10, 29);
    ctx.textAlign = "right";
    ctx.fillStyle = "#fde047";
    ctx.fillText(`${mins}:${secs}  K:${game.kills}`, sx + sw - 10, 29);
    ctx.textAlign = "left";

    // HP, Shield, XP Bars
    this.drawBar(ctx, sx, 46, sw, 17, game.player.hp / game.player.maxHp, "#dc2626", "#2c1317",
      `HP  ${Math.ceil(game.player.hp)}/${game.player.maxHp}`);
    this.drawBar(ctx, sx, 68, sw, 15, game.player.shield / game.player.maxShield, "#0284c7", "#0f2233",
      `SHD ${Math.floor(game.player.shield)}/${game.player.maxShield}${game.player.shieldCooldown <= 0 && game.player.shield < game.player.maxShield ? " +" : ""}`);
    this.drawBar(ctx, sx, 88, sw, 13, game.player.xp / game.player.xpNext, "#16a34a", "#112418",
      `LV ${game.player.level}  XP ${game.player.xp}/${game.player.xpNext}`);

    // Stats + rolling WPM / Streak strip
    const wpmVal = game.currentWpm();
    const wpmStr = wpmVal === null ? "--" : String(wpmVal);
    ctx.font = "12px monospace";
    ctx.fillStyle = "#cbd5e1";
    ctx.fillText(
      `DMG:${Math.round(game.player.dmgMult * 100)}% CRIT:${Math.round(game.player.critChance * 100)}% +${game.player.bonusPellets} | ${wpmStr} WPM x${game.streak}`,
      sx, 117
    );

    // Persistent Audio Controls Strip (ALWAYS visible even when Level-Up blinks!)
    const tName = this.audio ? this.audio.currentTrackName() : "Audio";
    ctx.fillStyle = "#1e1622";
    ctx.fillRect(sx, 125, sw - 118, 22);
    ctx.font = "11px monospace";
    ctx.fillStyle = "#94a3b8";
    ctx.fillText(`BGM: ${tName}`, sx + 8, 140);

    ctx.fillStyle = "#334155";
    ctx.fillRect(sx + sw - 112, 125, 52, 22);
    ctx.fillRect(sx + sw - 56, 125, 56, 22);
    ctx.fillStyle = "#f8fafc";
    ctx.fillText("NEXT", sx + sw - 100, 140);
    ctx.fillText(this.audio && this.audio.muted ? "UNMT" : "MUTE", sx + sw - 44, 140);

    this.clickZones.push({ x: sx + sw - 112, y: 125, w: 52, h: 22, action: "next_track" });
    this.clickZones.push({ x: sx + sw - 56, y: 125, w: 56, h: 22, action: "toggle_mute" });

    // Dedicated Blinking Manual Level-Up Banner (never covers BGM controls!)
    let listStartY = 174;
    if (game.player.pendingLevelUps > 0) {
      const blink = Math.floor(nowMs / 260) % 2 === 0;
      ctx.fillStyle = blink ? "#eab308" : "#b45309";
      ctx.fillRect(sx, 152, sw, 26);
      ctx.strokeStyle = "#fef08a";
      ctx.lineWidth = 2;
      ctx.strokeRect(sx, 152, sw, 26);
      ctx.textAlign = "center";
      ctx.font = "bold 14px monospace";
      ctx.fillStyle = "#000000";
      ctx.fillText(`>>> LEVEL UP READY (x${game.player.pendingLevelUps}) [TAB] <<<`, sx + sw / 2, 170);
      ctx.textAlign = "left";
      this.clickZones.push({ x: sx, y: 152, w: sw, h: 26, action: "levelup" });
      listStartY = 198;
    }

    // Arsenal Header
    ctx.font = "bold 13px monospace";
    ctx.fillStyle = "#f97316";
    ctx.fillText(`ARSENAL (${game.weapons.length}/12) — TYPE TO RELOAD`, sx, listStartY - 6);

    const activeWords = game.typing.activeMatchedWords(game.weapons);
    let y = listStartY;
    const cardH = 40;
    for (const gun of game.weapons) {
      if (y + cardH > CANVAS_H - 6) break;
      const isEmpty = gun.ammo <= 0;
      const emptyBlink = isEmpty && Math.floor(nowMs / 300) % 2 === 0;

      ctx.fillStyle =
        gun.reloadFlash > 0 ? "#123042" :
        gun.fireFlash > 0 ? "#3b1d1d" :
        isEmpty ? "#241116" : "#1c1520";
      ctx.fillRect(sx, y, sw, cardH - 3);
      ctx.strokeStyle =
        gun.reloadFlash > 0 ? "#38bdf8" :
        emptyBlink ? "#ef4444" :
        gun.fireFlash > 0 ? "#fde047" : "#322436";
      ctx.lineWidth = (gun.reloadFlash > 0 || emptyBlink) ? 2 : 1;
      ctx.strokeRect(sx, y, sw, cardH - 3);

      // Line 1: Gun Name + Live Ammo Counter + Tag
      ctx.font = "bold 12px monospace";
      ctx.fillStyle = isEmpty ? "#94a3b8" : gun.color;
      ctx.fillText(gun.displayName || gun.name, sx + 8, y + 14);

      ctx.textAlign = "right";
      ctx.font = "bold 11px monospace";
      if (isEmpty) {
        ctx.fillStyle = emptyBlink ? "#fca5a5" : "#ef4444";
        ctx.fillText(`EMPTY! [${gun.tag}]`, sx + sw - 8, y + 14);
      } else {
        ctx.fillStyle = gun.reloadFlash > 0 ? "#7dd3fc" : "#fde047";
        ctx.fillText(`${gun.ammo}/${gun.maxAmmo} [${gun.tag}]`, sx + sw - 8, y + 14);
      }
      ctx.textAlign = "left";

      // Spaceless contiguous component word pills
      let wx = sx + 8;
      ctx.font = "bold 12px monospace";
      for (let wi = 0; wi < gun.words.length; wi++) {
        const w = gun.words[wi];
        const isHit = activeWords.has(w);
        const tw = ctx.measureText(w).width + 6;
        ctx.fillStyle = isHit ? "#166534" : (wi % 2 === 0 ? "#272030" : "#32283d");
        ctx.fillRect(wx, y + 18, tw, 14);
        ctx.fillStyle = isHit ? "#86efac" : (isEmpty ? "#fde047" : "#e2e8f0");
        ctx.fillText(w, wx + 3, y + 29);
        wx += tw;
      }

      // Slim live Ammo Gauge bar along bottom edge of card
      const ammoFrac = Math.max(0, Math.min(1, gun.ammo / Math.max(1, gun.maxAmmo)));
      ctx.fillStyle = "#0f0b12";
      ctx.fillRect(sx + 1, y + cardH - 6, sw - 2, 3);
      ctx.fillStyle = gun.reloadFlash > 0 ? "#38bdf8" : (ammoFrac > 0.35 ? "#22c55e" : "#f97316");
      ctx.fillRect(sx + 1, y + cardH - 6, Math.round((sw - 2) * ammoFrac), 3);

      y += cardH;
    }
  }

  renderTypingBar(ctx, game, nowMs) {
    ctx.fillStyle = "#110d14";
    ctx.fillRect(0, TYPING_Y, ARENA_W, TYPING_H);
    ctx.strokeStyle = "#7f1d1d";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, TYPING_Y);
    ctx.lineTo(ARENA_W, TYPING_Y);
    ctx.stroke();

    // Pause auto-check progress bar
    const prog = game.typing.pauseProgress();
    ctx.fillStyle = "#261c2c";
    ctx.fillRect(16, TYPING_Y + 10, ARENA_W - 32, 6);
    if (prog > 0) {
      ctx.fillStyle = prog > 0.7 ? "#facc15" : "#ef4444";
      ctx.fillRect(16, TYPING_Y + 10, (ARENA_W - 32) * prog, 6);
    }

    ctx.font = "bold 13px monospace";
    ctx.fillStyle = "#94a3b8";
    ctx.fillText("SPACELESS RELOAD STREAM (type gun words to reload — pause or 24 chars):", 18, TYPING_Y + 34);

    if (game.typing.discardFlash > 0 && game.typing.lastDiscarded.length > 0) {
      ctx.textAlign = "right";
      ctx.fillStyle = "#f87171";
      ctx.fillText(`Purged: ${game.typing.lastDiscarded.join(", ")}`, ARENA_W - 18, TYPING_Y + 34);
      ctx.textAlign = "left";
    } else if (game.volleyFlash > 0) {
      ctx.textAlign = "right";
      ctx.fillStyle = "#38bdf8";
      ctx.fillText(`RELOADED! (Streak x${game.streak})`, ARENA_W - 18, TYPING_Y + 34);
      ctx.textAlign = "left";
    }

    // Input box (flashes green/gold on volley fire!)
    ctx.fillStyle = "#1d1624";
    ctx.fillRect(16, TYPING_Y + 44, ARENA_W - 32, 56);
    ctx.strokeStyle = game.volleyFlash > 0 ? "#4ade80" : "#ef4444";
    ctx.lineWidth = game.volleyFlash > 0 ? 3 : 2;
    ctx.strokeRect(16, TYPING_Y + 44, ARENA_W - 32, 56);

    // Clipped & horizontally auto-scrolling word chips
    const tokens = game.typing.classifyTokens(game.weapons);
    const boxX = 18;
    const boxW = ARENA_W - 36;
    const cy = TYPING_Y + 79;
    ctx.font = "bold 22px monospace";

    let totalW = 16;
    const widths = tokens.map((tk) => {
      const tw = ctx.measureText(tk.word).width + 6;
      totalW += tw + 2;
      return tw;
    });
    const scrollX = Math.max(0, totalW - (boxW - 24));

    ctx.save();
    ctx.beginPath();
    ctx.rect(boxX, TYPING_Y + 46, boxW, 52);
    ctx.clip();

    let cx = 28 - scrollX;
    for (let i = 0; i < tokens.length; i++) {
      const tk = tokens[i];
      const tw = widths[i];
      let bg = "#334155", fg = "#f8fafc";
      if (tk.status === "match") { bg = "#14532d"; fg = "#4ade80"; }
      else if (tk.status === "partial") { bg = "#713f12"; fg = "#fde047"; }
      else if (tk.status === "typing") { bg = "#1e3a5f"; fg = "#7dd3fc"; }
      else { bg = "#450a0a"; fg = "#fca5a5"; }

      ctx.fillStyle = bg;
      ctx.fillRect(cx - 2, TYPING_Y + 54, tw, 36);
      ctx.fillStyle = fg;
      ctx.fillText(tk.word, cx + 1, cy);
      cx += tw + 2;
    }

    if (Math.floor(nowMs / 350) % 2 === 0) {
      ctx.fillStyle = "#fde047";
      ctx.fillRect(cx, TYPING_Y + 56, 12, 32);
    }
    ctx.restore();

    ctx.font = "12px monospace";
    ctx.fillStyle = "#64748b";
    ctx.fillText("GREEN=Reload ready  |  AMBER=Multi-word partial (kept)  |  RED=Junk (auto-purged)  |  TAB=Level Up", 18, TYPING_Y + 124);
  }

  renderLevelUpModal(ctx, game) {
    this.clickZones = [];
    ctx.fillStyle = "rgba(0, 0, 0, 0.76)";
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    const mx = 180, my = 80, mw = 920, mh = 540;
    ctx.fillStyle = "#18101c";
    ctx.fillRect(mx, my, mw, mh);
    ctx.strokeStyle = "#facc15";
    ctx.lineWidth = 4;
    ctx.strokeRect(mx, my, mw, mh);

    ctx.textAlign = "center";
    ctx.font = "bold 30px monospace";
    ctx.fillStyle = "#fde047";
    ctx.fillText(`LEVEL UP! CHOOSE UPGRADE (Remaining: ${game.player.pendingLevelUps})`, mx + mw / 2, my + 48);
    ctx.font = "15px monospace";
    ctx.fillStyle = "#cbd5e1";
    ctx.fillText("Press [1], [2], or [3] — or Click a Card (ESC to close)", mx + mw / 2, my + 78);
    ctx.textAlign = "left";

    game.draftChoices.forEach((ch, idx) => {
      const cx = mx + 36;
      const cy = my + 102 + idx * 136;
      const cw = mw - 72;
      const chH = 118;

      ctx.fillStyle = "#24192b";
      ctx.fillRect(cx, cy, cw, chH);
      ctx.strokeStyle = ch.type === "gun" ? ch.gun.color : "#4ade80";
      ctx.lineWidth = 2;
      ctx.strokeRect(cx, cy, cw, chH);

      if (ch.type === "gun") {
        const g = ch.gun;
        ctx.font = "bold 20px monospace";
        ctx.fillStyle = g.color;
        ctx.fillText(`[${idx + 1}] NEW GUN: ${g.displayName}  [${g.tag}]`, cx + 18, cy + 32);

        ctx.font = "bold 18px monospace";
        ctx.fillStyle = "#fde047";
        ctx.fillText(`Trigger (${g.words.length}w, no space): "${g.words.join("")}"`, cx + 22, cy + 62);

        ctx.font = "14px monospace";
        ctx.fillStyle = "#e2e8f0";
        ctx.fillText(g.desc, cx + 22, cy + 86);

        ctx.fillStyle = "#94a3b8";
        const extras = [];
        if (g.pierce > 1) extras.push(`Prc:${g.pierce}`);
        if (g.splash > 0) extras.push(`Spl:${g.splash}`);
        if (g.burn > 0) extras.push(`Burn:${g.burn.toFixed(1)}s`);
        if (g.armorPierce) extras.push("AP");
        const extraStr = extras.length ? ` ${extras.join(" ")}` : "";
        ctx.fillText(
          `DMG:${g.damage} Mag:${g.maxAmmo} ${(1 / g.fireInterval).toFixed(1)}/s Shots:${g.pellets} Shd:${g.shieldMult}x${extraStr}`,
          cx + 22, cy + 106
        );
      } else {
        ctx.font = "bold 20px monospace";
        ctx.fillStyle = "#4ade80";
        ctx.fillText(`[${idx + 1}] ${ch.upgrade.title}`, cx + 18, cy + 40);

        ctx.font = "16px monospace";
        ctx.fillStyle = "#e2e8f0";
        ctx.fillText(ch.upgrade.desc, cx + 22, cy + 78);
      }

      this.clickZones.push({ x: cx, y: cy, w: cw, h: chH, action: `pick_${idx}` });
    });
  }

  renderGameOverModal(ctx, game) {
    this.clickZones = [];
    ctx.fillStyle = "rgba(0, 0, 0, 0.78)";
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    const mx = 340, my = 150, mw = 600, mh = 395;
    ctx.fillStyle = "#1a0d11";
    ctx.fillRect(mx, my, mw, mh);
    ctx.strokeStyle = "#ef4444";
    ctx.lineWidth = 4;
    ctx.strokeRect(mx, my, mw, mh);

    ctx.textAlign = "center";
    ctx.font = "bold 42px monospace";
    ctx.fillStyle = "#ef4444";
    ctx.fillText("YOU WERE SLAIN", mx + mw / 2, my + 66);

    const mins = String(Math.floor(game.elapsed / 60)).padStart(2, "0");
    const secs = String(Math.floor(game.elapsed % 60)).padStart(2, "0");
    ctx.font = "18px monospace";
    ctx.fillStyle = "#f8fafc";
    ctx.fillText(`Time Survived : ${mins}:${secs}  (Wave ${game.wave})`, mx + mw / 2, my + 125);
    ctx.fillText(`Demons Slain  : ${game.kills}`, mx + mw / 2, my + 157);
    ctx.fillText(`Level Reached : ${game.player.level}  (Guns: ${game.weapons.length})`, mx + mw / 2, my + 189);
    ctx.fillText(`Volleys Fired : ${game.shotsFired}  (Reloads: ${game.reloadsCompleted}, Best: x${game.bestStreak})`, mx + mw / 2, my + 221);
    ctx.fillText(`Typing Speed  : ${game.averageWpm()} WPM`, mx + mw / 2, my + 253);

    ctx.font = "bold 22px monospace";
    ctx.fillStyle = "#fde047";
    ctx.fillText("Press ENTER, SPACE, R, or CLICK to Retry", mx + mw / 2, my + 335);
    ctx.textAlign = "left";

    this.clickZones.push({ x: 0, y: 0, w: CANVAS_W, h: CANVAS_H, action: "retry" });
  }

  drawBar(ctx, x, y, w, h, frac, fill, bg, label) {
    const f = Math.max(0, Math.min(1, frac));
    ctx.fillStyle = bg;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, Math.round(w * f), h);
    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, w, h);
    ctx.font = "bold 12px monospace";
    ctx.fillStyle = "#ffffff";
    ctx.fillText(label, x + 8, y + h - 4);
  }
}
