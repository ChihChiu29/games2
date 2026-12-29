# StepParty Project Instructions (`stepparty/AGENTS.md`)

Project-specific rules for **StepParty / PawParty** (`com.stepparty.app`), supplementing the repo-level `AGENTS.md`.

## 0. Mandatory Architecture & Design Docs (Read Before Changing Code or Design)
- **[`design_principle.md`](./design_principle.md)** — Timeless architectural principles (strict data channel isolation, zero UI/logic duplication, standalone context-free dialogs with a real dialog stack, unified notification bus, offline-first UX).
  - **Every future feature, bug fix, or refactor MUST strictly follow `design_principle.md`.**
  - **Do NOT modify `design_principle.md`** unless the user explicitly asks to change a principle.
- **[`design.md`](./design.md)** — Living system & feature design doc (data channeling map, persistent shared chrome, tab layout, standalone dialog catalog, unified in-app & Android OS notification architecture, and modular RN layout).
  - **Update `design.md` whenever adding new features or changing architecture.**
  - **Mandatory Cross-Check:** Whenever proposing or making any change to `design.md` (or implementing a change), explicitly cross-check the proposal against every section of `design_principle.md` to ensure zero conflicts, zero duplicated controls/components, and clean data-channel boundaries.

### Mandatory Change Workflow (Follow in Exact Order on Every Request)
Whenever the user makes a feature, bug-fix, or refactor request (skip only for pure Q&A):
1. **Write `stepparty/todo.md`** with a concrete, ordered plan of how to achieve what the user asked (every requested item explicitly listed so nothing gets dropped).
2. **Check `todo.md` against `design.md` and `design_principle.md`** — modify the plan if there are any conflicts, duplicated controls/components, data-channel leaks, or unnecessary APK changes (prefer server-driven → OTA → APK last).
3. **Implement the change** (updating `todo.md` progress as you go).
4. **Run an independent subagent** (fresh conversation context) to audit/verify the built output & code for issues, and fix every issue found.
5. **If any issue was found in step #4, repeat step #4** (rebuild + re-verify with a fresh independent subagent) until an independent subagent returns `VERDICT: NO ISSUES FOUND`.
6. **Evaluate `design.md`:** Check if the change is significant enough that `design.md` should be updated to stay accurate.
7. **If `design.md` is updated**, double-check that the updated `design.md` satisfies every rule in `design_principle.md`.
8. **If the answer to #7 is NO**, go back to **step #2** and revise the plan/implementation.
9. **If the answer to #7 is YES** (or `design.md` needed no update), we are done — commit, push, and publish.

## 1. Monthly / New Gacha Banner Switch Runbook (Mandatory — Follow in Exact Order)
Whenever the user asks to **"change banner"** or add a new monthly banner, follow every step below in order (do not skip any):

1. **Generate & Slice Pets/Skins (Right-Facing Mandatory):**
   - Generate the new banner's 2-frame running pets (standard 12-pet rarity split: 4 Common `weight=12`, 4 Rare `weight=8`, 2 Epic `weight=5`, 2 Legend `weight=3`), with concise English (`nameEn`) + Traditional Chinese (`nameZh`) + Korean (`nameKo`) names.
   - Slice into `256×256` transparent PNGs (`ic_char_<id>_1.png`, `ic_char_<id>_2.png`) in `stepparty/banners/<banner-id>/sprites/` (save raw sheets in `raw/`).
   - **Run the Pet Sprite Quality Audit (§1.1 below)** on every generated/edited pet sprite before proceeding.

### 1.1 Pet Sprite & Image Quality Audit Checklist (Mandatory for Every New or Edited Pet)
Never publish a new banner, exclusive pet, or repaired sprite until **every** check below passes:
1. **Run the automated solidity & pairing auditor:**
   ```bash
   python3 stepparty/tools/audit_pet_sprites.py
   ```
   Confirm **0 issues** — every sprite must have:
   - **Solid body fill ratio `>= 40%`** (catches white/light fur accidentally eaten by background-removal flood-fill through tiny outline gaps, e.g. whisker gaps).
   - **Interior transparent holes `< 2%`** and **semi-transparent haze `< 10%`**.
   - Both `_1.png` and `_2.png` present with identical dimensions (`256×256` RGBA PNG).
2. **Visually inspect every sprite on a contrasting colored background (NOT white!):**
   - Render a contact sheet over bright meadow green (`#96E18C`, matching Pet Park grass) or dark slate before shipping — white-background viewers hide transparent bodies and stray white edge halos.
   - Verify crisp outlines, clean alpha edges (zero jagged white square artifacts or background remnants), and **100% solid interior fill**.
3. **Anatomy, limbs & 2-frame consistency check (inspect both `_1` and `_2`):**
   - Verify the **correct number of hands/arms, legs/feet, ears, eyes, and tails** — reject or regenerate any sprite with extra/missing limbs, fused paws, or detached floating fragments.
   - Verify **frame-1 vs frame-2 consistency**: same body size, colors, face, and accessories (no flickering/disappearing props or sudden scale jumps between running frames).
   - **Right-facing mandatory:** 100% of characters must face and run to the **right** (flip both frames via `FLIP_HORIZONTAL_NAMES` in `tools/slice_stickers.py` if any face left, so Party race tracks and Pet Park `scaleX: -1` flipping stay uniform).
4. **OTA cache-busting when repairing an existing sprite:**
   - If fixing an already-published sprite PNG under `stepparty/banners/`, add/bump a `?v=N` query param in `SPRITE_URL_OVERRIDES` ([`PetSprite.tsx`](./src/rn/src/components/PetSprite.tsx)) so Android devices immediately fetch the repaired image via Pure OTA instead of serving the cached old PNG.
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

## Artistic Theme Design Principle ("Signature-Shape First, Never Rectangular")
- **Do NOT touch `classic` (Classic) or `glass` (Warm Tinted Glass)** — they are already polished baseline themes.
- **For all artistic themes (`ukiyoe`, `celestial`, `stained`, `sketch`), NEVER ship plain rectangles with corner stickers.** Every surface must embody the theme's most iconic physical silhouette via `PawSvgView` (`CardShapes.ts`, `ProgressBar.tsx`, `ThemeSvgs.ts`):
  1. **Cards = Signature Silhouette:** Every card's outer contour must be unmistakably non-rectangular and derived from the theme's signature motif (e.g., `ukiyoe` → breaking Hokusai Great Waves with seafoam claws & rolling troughs; `celestial` → crescent-cutout astrolabe medallions & starlight arches; `stained` → Gothic cathedral pointed lancet & rose windows; `sketch` → hand-torn deckled journal pages & taped cutouts).
  2. **Progress Bars ≠ Flat Rectangles:** Replace flat rectangular bars with theme-native non-flat SVG meters (e.g., `ukiyoe` → undulating sine-wave ocean current breaking into a white seafoam crest at `pct%`; `celestial` → curved shooting-comet constellation orbit ending in a radiant Polaris star at `pct%`).
  3. **Inner Chrome Matches the World:** Speech bubbles (`CyclingSpeechBubble.tsx`), section headers (`SectionHeader.tsx`), and bottom navigation (`App.tsx`) must shed sharp rectangular borders and adopt the same organic/sculpted silhouette language while keeping high-contrast readable interiors and safe padding on 720p screens.
