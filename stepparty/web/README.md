# PawParty Official Website (`stepparty/web/`)

Public promotional & live-banner website for **PawParty** — zero build step, zero backend, zero PII, hosted exclusively on **$0/month Cloudflare Pages**.

- **Live URL:** https://pawparty-en9.pages.dev/

## Features
- **Trilingual (`EN` / `繁中` / `한국어`)** with automatic browser language detection and lazy-loaded CJK fonts.
- **Interactive Party Track Demo** with animated 2-frame pet sprites and clickable **Cheer 👏** / **Snack 🍡** buttons (fictional mascots only — zero real user data).
- **Live Seasonal Gacha Banners & 5♥ Postcards** fetched dynamically from `stepparty/banners/*/season.json` on GitHub (reveals at most 3 featured pets per banner; remaining pets stay as spoiler-free inline SVG silhouettes).
- **7 Interactive Visual Themes** (Frosted Glass, Midnight Glass, Celestial Night, Carved Relief, Scrapbook, Classic Cozy, Ukiyo-e) with WCAG 2.1 AA contrast across all themes.
- **Live Download Section** synced with `stepparty/VERSION`, `stepparty/ota/v4/manifest.json`, and GitHub Releases (cached 60 min in `localStorage`).

## Local Preview
- Standalone no-cache dev server (LAN-accessible):
  ```bash
  ./stepparty/web/script/start_dev.sh
  ```
- Or via the repo root static server: `http://<LAN_IP>:3000/stepparty/web/`

## How to Update & Deploy Locally (Cloudflare Pages)

### One-Time Credential Setup (Local Only — Never Commit)
Store your Cloudflare Pages API token (permission: **Account → Cloudflare Pages → Edit**) in the gitignored local file `stepparty/firebase/cloudflare_token.txt` (`chmod 600`):
```bash
CLOUDFLARE_API_TOKEN=<your_token>
CLOUDFLARE_ACCOUNT_ID=<your_account_id>
CLOUDFLARE_PAGES_PROJECT=pawparty
```

### Deploy Changes
1. Edit files in `stepparty/web/` (`index.html`, `styles.css`, `app.js`, or `assets/icon.png`) and preview locally with `./stepparty/web/script/start_dev.sh`.
2. Run the deploy script from the repo root:
   ```bash
   ./stepparty/web/script/deploy.sh
   ```
   The script:
   - Runs `node --check stepparty/web/app.js`.
   - Stages **only** the 4 public files (`index.html`, `styles.css`, `app.js`, `assets/icon.png`) into a temporary directory so `README.md` and `script/` are never published.
   - Uploads to Cloudflare Pages (`pawparty`, branch `main`) via `wrangler@3` (compatible with Node 18+).
   - Verifies `https://pawparty-en9.pages.dev/` returns `200 OK`.
3. Commit and push your source changes under `stepparty/web/` to `origin/main`.

> **Note on Dynamic Data:** Banner pets, drop rates, postcards, and latest APK/OTA version numbers are fetched live from GitHub (`ChihChiu29/games2`), so publishing a new banner or OTA release updates the website automatically without redeploying `stepparty/web/`.

## Content & Privacy Rules
- **Zero PII** — never add room lookup, user profiles, or real player names.
- **Spoiler-free banners** — reveal at most 3 pets per seasonal banner; keep remaining pets as generic SVG silhouettes with no sprite filenames or pet IDs in the DOM.
- **Public assets only** — never reference `stepparty/banners/exclusive/` or `stepparty/banners/starters/`.
