# StepParty Project Instructions (`stepparty/AGENTS.md`)

Project-specific rules for **StepParty** (`com.stepparty.app`), supplementing the repo-level `AGENTS.md`.

## 1. New Gacha Banner Checklist (Mandatory)
- **All animals MUST face and run to the RIGHT:** Whenever generating, slicing, or uploading a new Gacha banner, **visually inspect a contact sheet of every character** before publishing. If any character faces or runs to the left, horizontally flip both of its animation frames (`Image.Transpose.FLIP_LEFT_RIGHT` via `FLIP_HORIZONTAL_NAMES` in `tools/slice_stickers.py`) and re-verify visually so **100% of characters run to the right**.
- **Archive every banner cleanly in `stepparty/banners/<banner-id>/`:**
  - `raw/` — original sprite sheets
  - `sprites/` — sliced 256×256 transparent right-facing PNGs (`ic_char_<id>_1.png`, `ic_char_<id>_2.png`)
  - `season.json` — Firestore manifest with permanent `https://raw.githubusercontent.com/ChihChiu29/games2/main/stepparty/banners/<banner-id>/sprites/...` URLs so any banner can be switched or restored live via `tools/publish_gacha_season.py` with **zero APK rebuild**.
- Update `stepparty/banners/README.md` whenever a new banner is added or switched.

## 2. Server-Driven Ticket Cost & Promotions
- **Global ticket cost:** Controlled via `stepsPerDraw` in Firestore `gachaSeasons/{yyyy-MM}` (publish via `tools/publish_gacha_season.py`).
- **Per-user promotions:** Set/clear `stepsPerDrawOverride` via `tools/set_user_promo.py`, or grant bonus pulls via `tools/grant_bonus_tickets.py`.

## 3. Builds, QA & Releases
- **Low-memory Gradle builds:** Always build via `stepparty/build.sh` (uses `--no-daemon --max-workers=2` and low-heap `gradle.properties` to prevent OOM kills on 8 GB hosts).
- **GitHub Releases:** After an independent QA subagent passes with `NO ISSUES FOUND`, push source changes to `origin/main` and publish the built APK to GitHub Releases via `tools/publish_github_release.py` (which automatically prunes old `stepparty-v*` releases/tags so only the latest 3 are kept). Never commit `.apk`, `google-services.json`, `service-account.json`, or `github_token.txt`.
