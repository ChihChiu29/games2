# PawParty Official Website (`stepparty/web/`)

Public promotional & live-banner website for **PawParty** — zero build step, zero backend, zero PII, designed for **$0/month Cloudflare Pages** hosting.

## Features
- **Trilingual (`EN` / `繁中` / `한국어`)** with automatic browser language detection.
- **Interactive Party Track Demo** with animated 2-frame pet sprites and clickable **Cheer 👏** / **Snack 🍡** buttons (fictional mascots only — zero real user data).
- **Live Seasonal Gacha Banners & 5♥ Postcards** fetched dynamically from `stepparty/banners/*/season.json` on GitHub.
- **7 Interactive Visual Themes** (Frosted Glass, Midnight Glass, Celestial Night, Carved Relief, Scrapbook, Classic Cozy, Ukiyo-e) that transform the site live.
- **Live Download Section** synced with `stepparty/VERSION`, `stepparty/ota/v4/manifest.json`, and GitHub Releases.

## Local Preview
- Via the repo static server: `http://<LAN_IP>:3000/stepparty/web/`
- Or standalone no-cache dev server: `./stepparty/web/script/start_dev.sh` (port `4739`)

## Deploy to Cloudflare Pages ($0/month)
1. Open **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**.
2. Select repository `ChihChiu29/games2`, branch `main`.
3. Configure build settings:
   - **Framework preset:** `None`
   - **Build command:** *(leave empty)*
   - **Build output directory:** `stepparty/web`
4. Click **Save and Deploy** — live in ~10 seconds at `https://<project>.pages.dev` (and you can attach a custom domain anytime under **Custom domains**).
