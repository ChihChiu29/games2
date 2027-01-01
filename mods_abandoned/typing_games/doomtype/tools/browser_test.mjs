#!/usr/bin/env node
/**
 * Headless Chromium (CDP) live playtest & screenshot capture for DoomType.
 * Uses Node 26 built-in WebSocket + fetch (zero npm dependencies).
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

import os from "node:os";

const WEB_DIR = "/home/chih/Workspace/git/games2/typing_games/doomtype/web";
const CHROME = "/home/chih/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome";
const OUT_DIR = process.argv[2] || "/home/chih/.gemini/antigravity-cli/brain/a082637b-0a8d-4656-bfd6-b1fafa47437b/scratch/doomtype_shots";
const HTTP_PORT = 18765;
const CDP_PORT = 19222;
const PROFILE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "doomtype-chrome-"));

fs.mkdirSync(OUT_DIR, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 1. Start static HTTP server
const httpd = spawn("python3", ["-m", "http.server", String(HTTP_PORT), "--bind", "127.0.0.1"], {
  cwd: WEB_DIR,
  stdio: "ignore",
});

// 2. Start headless Chromium with fresh profile + zero disk cache (no stale JS!)
const chrome = spawn(CHROME, [
  "--headless=new",
  "--no-sandbox",
  "--disable-gpu",
  "--disk-cache-size=1",
  `--user-data-dir=${PROFILE_DIR}`,
  "--autoplay-policy=no-user-gesture-required",
  `--remote-debugging-port=${CDP_PORT}`,
  "--window-size=1280,720",
  `http://127.0.0.1:${HTTP_PORT}/index.html?v=${Date.now()}`,
], { stdio: "ignore" });

function cleanup() {
  try { chrome.kill("SIGTERM"); } catch {}
  try { httpd.kill("SIGTERM"); } catch {}
  try { fs.rmSync(PROFILE_DIR, { recursive: true, force: true }); } catch {}
}
process.on("exit", cleanup);

async function connectCDP() {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`);
      const list = await res.json();
      const page = list.find((t) => t.type === "page" && t.webSocketDebuggerUrl);
      if (page) return page.webSocketDebuggerUrl;
    } catch {}
    await sleep(150);
  }
  throw new Error("Could not connect to Chromium CDP");
}

let msgId = 1;
const pending = new Map();
const errors = [];

function createClient(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    ws.addEventListener("open", () => {
      const send = (method, params = {}) =>
        new Promise((res, rej) => {
          const id = msgId++;
          pending.set(id, { res, rej });
          ws.send(JSON.stringify({ id, method, params }));
        });
      resolve({ ws, send });
    });
    ws.addEventListener("message", (ev) => {
      const data = JSON.parse(ev.data);
      if (data.id && pending.has(data.id)) {
        const { res, rej } = pending.get(data.id);
        pending.delete(data.id);
        if (data.error) rej(new Error(data.error.message));
        else res(data.result);
      } else if (data.method === "Runtime.exceptionThrown") {
        errors.push(`EXCEPTION: ${data.params.exceptionDetails.text}`);
      } else if (data.method === "Runtime.consoleAPICalled" && data.params.type === "error") {
        errors.push(`CONSOLE_ERROR: ${JSON.stringify(data.params.args)}`);
      }
    });
    ws.addEventListener("error", reject);
  });
}

async function main() {
  const wsUrl = await connectCDP();
  const { ws, send } = await createClient(wsUrl);
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", {
    width: 1280, height: 720, deviceScaleFactor: 1, mobile: false,
  });

  await sleep(900);

  const shot = async (name) => {
    const r = await send("Page.captureScreenshot", { format: "png" });
    const p = path.join(OUT_DIR, `${name}.png`);
    fs.writeFileSync(p, Buffer.from(r.data, "base64"));
    console.log("SHOT:", p);
  };

  const key = async (k, code = "") => {
    const params = { type: "keyDown", key: k, code: code || k };
    if (k.length === 1) params.text = k;
    await send("Input.dispatchKeyEvent", params);
    await send("Input.dispatchKeyEvent", { type: "keyUp", key: k, code: code || k });
    await sleep(30);
  };

  const typeStr = async (s) => {
    for (const ch of s) await key(ch, ch === " " ? "Space" : `Key${ch.toUpperCase()}`);
  };

  // 1. Title screen
  await shot("01_title");

  // 2. Start run with Enter
  await key("Enter", "Enter");
  await sleep(500);
  await shot("02_start");

  // Read dynamically rolled starter gun phrases from the 9,275-word dictionary!
  const startersRes = await send("Runtime.evaluate", {
    expression: `window.__DOOMTYPE__.game.weapons.map(w => w.words)`,
    returnByValue: true,
  });
  const [w0, w1, w2] = startersRes.result.value;

  // 3. Type SPACELESS non-stop: w2[0] + w0[0] + w2[1] + w1[0] -> fires Plasma + Pistol + Shotgun!
  await typeStr(`${w2[0]}${w0[0]}${w2[1]}${w1[0]}`);
  await sleep(600);
  await shot("03_combat_firing");

  // 4. Test spaceless partial multi-word match + junk typing (before pause triggers)
  await typeStr(`${w2[0]}qqq`);
  await sleep(120);
  await shot("04_typing_chips");

  // Wait for pause auto-check to purge 'qqq' and keep w2[0]
  await sleep(650);
  await typeStr(`${w2[1]}${w0[0]}`);
  await sleep(250);

  // 5. Fight enough to trigger pending Level-Up, then press Tab!
  await send("Runtime.evaluate", {
    expression: `(() => {
      const g = window.__DOOMTYPE__.game;
      g.spawnEnemy("shield_trooper");
      g.spawnEnemy("cacodemon");
      g.player.xp = g.player.xpNext - 1;
      g.onEnemyKilled(g.enemies[0] || { x: 200, y: 200, def: { xp: 20, boss: false } });
      return { pending: g.player.pendingLevelUps, kills: g.kills, shots: g.shotsFired };
    })()`,
    returnByValue: true,
  });
  await sleep(300);
  await shot("05_levelup_blinking");

  await key("Tab", "Tab");
  await sleep(200);
  await shot("06_levelup_modal");

  // Pick card 1
  await key("1", "Digit1");
  await sleep(300);
  await shot("07_after_upgrade");

  // Print live runtime state summary
  const summary = await send("Runtime.evaluate", {
    expression: `(() => {
      const g = window.__DOOMTYPE__.game;
      const imgs = Object.entries(window.__DOOMTYPE__.renderer.sprites.images)
        .map(([k, v]) => [k, v.complete && v.naturalWidth > 0]);
      return {
        state: g.state,
        weapons: g.weapons.map(w => ({ name: w.displayName || w.name, words: w.words })),
        hp: g.player.hp, shield: g.player.shield,
        shotsFired: g.shotsFired,
        spritesLoaded: imgs.filter(x => x[1]).length + "/" + imgs.length,
        failedSprites: imgs.filter(x => !x[1]).map(x => x[0]),
      };
    })()`,
    returnByValue: true,
  });
  console.log("SUMMARY:", JSON.stringify(summary.result.value, null, 2));
  console.log("ERRORS:", errors.length ? errors : "NONE");

  ws.close();
  cleanup();
  process.exit(errors.length ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  cleanup();
  process.exit(1);
});
