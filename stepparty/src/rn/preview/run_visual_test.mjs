#!/usr/bin/env node
/**
 * Lightweight Linux visual test runner for PawParty React Native UI:
 * - Bundles src/App.tsx with esbuild + react-native-web (~150ms)
 * - Serves real Android drawable PNGs & exclusive pet PNGs over local HTTP
 * - Launches existing Playwright Chromium at 360x800 phone viewport
 * - Captures screenshots of all 5 tabs + Pet Care modal and checks for 0 console/page errors!
 */
import esbuild from 'esbuild';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const RN_DIR = path.resolve(__dirname, '..');
const STEPPARTY_DIR = path.resolve(RN_DIR, '..', '..');
const DRAWABLES_DIR = path.join(STEPPARTY_DIR, 'src', 'android', 'app', 'src', 'main', 'res', 'drawable-nodpi');
const EXCLUSIVE_DIR = path.join(STEPPARTY_DIR, 'banners', 'exclusive');
const OUT_DIR = path.join(__dirname, 'screenshots');

fs.mkdirSync(OUT_DIR, { recursive: true });

// 1. Bundle webEntry.tsx with esbuild (aliasing react-native -> react-native-web)
const buildResult = await esbuild.build({
  entryPoints: [path.join(__dirname, 'webEntry.tsx')],
  bundle: true,
  write: false,
  format: 'iife',
  jsx: 'automatic',
  alias: { 'react-native': 'react-native-web' },
  define: { __DEV__: 'false', 'process.env.NODE_ENV': '"production"', global: 'globalThis' },
});
const bundleJs = buildResult.outputFiles[0].text;

const indexHtml = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <style>
    html, body, #root { height: 100%; margin: 0; padding: 0; background: #FFF9F4; font-family: system-ui, -apple-system, sans-serif; }
    #root { display: flex; flex-direction: column; }
  </style>
</head>
<body>
  <div id="root"></div>
  <script src="/bundle.js"></script>
</body>
</html>`;

// 2. Serve bundle + real drawables + exclusive sprites on ephemeral localhost port
const server = http.createServer((req, res) => {
  const url = req.url || '/';
  if (url === '/favicon.ico') {
    res.writeHead(204);
    res.end();
    return;
  }
  if (url === '/' || url === '/index.html') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(indexHtml);
    return;
  }
  if (url === '/bundle.js') {
    res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
    res.end(bundleJs);
    return;
  }
  if (url.startsWith('/drawables/')) {
    const file = path.join(DRAWABLES_DIR, path.basename(url));
    if (fs.existsSync(file)) {
      res.writeHead(200, { 'Content-Type': 'image/png' });
      fs.createReadStream(file).pipe(res);
      return;
    }
  }
  if (url.startsWith('/exclusive/')) {
    const rel = url.slice('/exclusive/'.length);
    const file = path.resolve(EXCLUSIVE_DIR, rel);
    if (file.startsWith(EXCLUSIVE_DIR) && fs.existsSync(file)) {
      const ct = file.endsWith('.webp') ? 'image/webp' : 'image/png';
      res.writeHead(200, { 'Content-Type': ct });
      fs.createReadStream(file).pipe(res);
      return;
    }
  }
  res.writeHead(404);
  res.end('Not found');
});

await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;
const baseUrl = `http://127.0.0.1:${port}/`;

// 3. Launch cached Playwright Chromium at 360x800 phone size
const execPath = '/home/chih/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome';
const browser = await chromium.launch({ executablePath: execPath, headless: true });
const page = await browser.newPage({ viewport: { width: 360, height: 800 }, deviceScaleFactor: 2 });

const errors = [];
page.on('pageerror', err => {
  console.error('PAGEERROR:', err.message);
  errors.push(`PAGEERROR: ${err.message}`);
});
page.on('console', msg => {
  if (msg.type() === 'error') {
    console.error('CONSOLE_ERROR:', msg.text());
    errors.push(`CONSOLE_ERROR: ${msg.text()}`);
  }
});

try {
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(700);

  await page.screenshot({ path: path.join(OUT_DIR, '01_party.png') });
  console.log('Captured 01_party.png');

  // Tab 1: Pets (defaults to Gacha sub-tab -> switch to Collection to open Pet Care modal)
  await page.getByText(/寵物/).last().click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(OUT_DIR, '02_pets.png') });
  console.log('Captured 02_pets.png');

  await page.getByText(/寵物\(\d\/3\)/).first().click();
  await page.waitForTimeout(300);

  // Tap exclusive pet to open Pet Care modal
  await page.getByText('雪絨帽小Cato').first().click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(OUT_DIR, '02b_pet_care_modal.png') });
  console.log('Captured 02b_pet_care_modal.png');
  await page.getByText('✕').last().click();
  await page.waitForTimeout(200);

  // Switch to Pet Park sub-tab
  await page.getByText(/公園/).first().click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(OUT_DIR, '02c_pet_park.png') });
  console.log('Captured 02c_pet_park.png');

  // Tab 2: Social (Group Chat + Postcards)
  await page.getByText(/社交|群聊|動態/).last().click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(OUT_DIR, '03_social_moments.png') });
  console.log('Captured 03_social_moments.png');

  await page.getByText(/明信片/).first().click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(OUT_DIR, '03b_social_postcards.png') });
  console.log('Captured 03b_social_postcards.png');

  // Tab 3: History
  await page.getByText(/紀錄/).last().click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(OUT_DIR, '04_history.png') });
  console.log('Captured 04_history.png');

  // Tab 4: Settings
  await page.getByText(/設定/).last().click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(OUT_DIR, '05_settings.png') });
  console.log('Captured 05_settings.png');

  if (errors.length > 0) {
    console.error('RUNTIME ERRORS DETECTED:\n' + errors.join('\n'));
    process.exitCode = 1;
  } else {
    console.log('ALL 8 SCREENSHOTS CAPTURED WITH 0 ERRORS!');
  }
} finally {
  await browser.close();
  server.close();
}
