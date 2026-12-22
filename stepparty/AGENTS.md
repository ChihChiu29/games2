# StepParty Project Instructions (`stepparty/AGENTS.md`)

Project-specific rules for **StepParty / PawParty** (`com.stepparty.app`), supplementing the repo-level `AGENTS.md`.

## 0. Mandatory Architecture & Design Docs (Read Before Changing Code or Design)
- **[`design_principle.md`](./design_principle.md)** — Timeless architectural principles (strict data channel isolation, zero UI/logic duplication, standalone context-free dialogs with a real dialog stack, unified notification bus, offline-first UX).
  - **Every future feature, bug fix, or refactor MUST strictly follow `design_principle.md`.**
  - **Do NOT modify `design_principle.md`** unless the user explicitly asks to change a principle.
- **[`design.md`](./design.md)** — Living system & feature design doc (data channeling map, persistent shared chrome, tab layout, standalone dialog catalog, unified in-app & Android OS notification architecture, and modular RN layout).
  - **Update `design.md` whenever adding new features or changing architecture.**
  - **Mandatory Cross-Check:** Whenever proposing or making any change to `design.md` (or implementing a change), explicitly cross-check the proposal against every section of `design_principle.md` to ensure zero conflicts, zero duplicated controls/components, and clean data-channel boundaries.

## 1. Monthly / New Gacha Banner Switch Runbook (Mandatory — Follow in Exact Order)
Whenever the user asks to **"change banner"** or add a new monthly banner, follow every step below in order (do not skip any):

1. **Generate & Slice Pets/Skins (Right-Facing Mandatory):**
   - Generate the new banner's 2-frame running pets (standard 12-pet rarity split: 4 Common `weight=12`, 4 Rare `weight=8`, 2 Epic `weight=5`, 2 Legend `weight=3`), with concise English (`nameEn`) + Traditional Chinese (`nameZh`) names.
   - Slice into `256×256` transparent PNGs (`ic_char_<id>_1.png`, `ic_char_<id>_2.png`) in `stepparty/banners/<banner-id>/sprites/` (save raw sheets in `raw/`).
   - **Visually inspect a contact sheet of every character.** If any character faces or runs to the left, horizontally flip both frames (`FLIP_HORIZONTAL_NAMES` in `tools/slice_stickers.py`) and re-verify visually so **100% of characters run to the right**.
2. **Generate Per-Pet 5-Heart Souvenir Postcards:**
   - Generate **1 unique illustrated 3:2 scenic postcard per pet** matching that pet's theme & banner aesthetic (with **no text, no words, no characters/animals**, and a calm bottom-right corner for the pet sprite).
   - **Visually inspect a contact sheet of all souvenir postcards**, resize to `720×480` WebP (`quality=82`), and save to `stepparty/banners/<banner-id>/postcards/pc_<skin_id>.webp`.
3. **Write `stepparty/banners/<banner-id>/season.json`:**
   - Set `seasonId` (`yyyy-MM`), `themeIcon`, `titleEn`, `titleZh`, `stepsPerDraw` (default `20000`), `pityThreshold` (`3`), and `skins[]`.
   - Every skin entry MUST include permanent GitHub raw URLs for `frame1Url`, `frame2Url` (`.../banners/<banner-id>/sprites/ic_char_<id>_{1,2}.png`), and `souvenirPostcardUrl` (`.../banners/<banner-id>/postcards/pc_<id>.webp`).
4. **Check Banner Frame Theme (Optional APK Update):**
   - Switching banners normally requires **zero APK rebuild** (sprites & souvenir postcards load live via GitHub raw URLs). Only rebuild/release an APK if adding a brand-new postcard frame color palette (`PostcardCatalog.frameThemeForSeason` / `PostcardComponents.kt`) or new snack items (`FoodModels.kt`).
5. **Update `stepparty/banners/README.md`:**
   - Record the new banner folder, theme, skin & souvenir counts, and mark which banner is currently Active.
6. **Commit & Push Assets to GitHub `origin/main` FIRST:**
   - Push `stepparty/banners/<banner-id>/` (raw, sprites, postcards, `season.json`) and `banners/README.md` to `origin/main` **before** publishing to Firestore so all `raw.githubusercontent.com` URLs return HTTP 200 immediately (spot-check 1 sprite + 1 postcard URL with `curl -I`).
7. **Publish Banner to Firestore:**
   - Validate with `python3 stepparty/tools/publish_gacha_season.py stepparty/banners/<banner-id>/season.json --dry-run`, then publish without `--dry-run`.
8. **Run Monthly Firestore TTL Cleanup:**
   - Run `python3 stepparty/tools/cleanup_expired_firestore.py --dry-run`, review counts, then run `python3 stepparty/tools/cleanup_expired_firestore.py` to purge expired unaccepted transit postcards (>14 days) and inactive player data (>6 months).

## 2. Server-Driven Ticket Cost & Promotions
- **Global ticket cost:** Controlled via `stepsPerDraw` in Firestore `gachaSeasons/{yyyy-MM}` (publish via `tools/publish_gacha_season.py`).
- **Per-user promotions:** Set/clear `stepsPerDrawOverride` via `tools/set_user_promo.py`, or grant bonus pulls via `tools/grant_bonus_tickets.py`.

## 3. Builds, QA & Releases
- **Low-memory Gradle builds:** Always build via `stepparty/build.sh` (uses `--no-daemon --max-workers=2` and low-heap `gradle.properties` to prevent OOM kills on 8 GB hosts).
- **GitHub Releases:** After an independent QA subagent passes with `NO ISSUES FOUND`, push source changes to `origin/main` and publish the built APK to GitHub Releases via `tools/publish_github_release.py` (which automatically prunes old `stepparty-v*` releases/tags so only the latest 3 are kept). Never commit `.apk`, `google-services.json`, `service-account.json`, or `github_token.txt`.
