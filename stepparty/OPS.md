# PawParty / StepParty — Operations, Infrastructure & Runbook (`OPS.md`)

Central reference for all live services, free-tier infrastructure, local secret files, Firestore config docs, and admin/release commands.
*(Zero secrets are stored in this file — only file paths, public endpoints, and commands.)*

---

## 1. Live $0/month Infrastructure Stack

| Service | Plan & Quota | Live Identifier / Endpoint | Purpose |
|---|---|---|---|
| **Firebase** | Spark Free Tier ($0/mo) | Project ID: `stepparty-30207`<br>Service Account: `firebase-adminsdk-fbsvc@stepparty-30207.iam.gserviceaccount.com` | Anonymous Auth, Cloud Firestore (rooms, steps, chat, postcards, gacha), FCM push delivery |
| **Cloudflare Workers** | Free Tier ($0/mo, 100k req/day) | Subdomain: `chih-chiu-91.workers.dev`<br>Worker: `https://pawparty-fcm-relay.chih-chiu-91.workers.dev` | Authenticated FCM HTTP v1 push relay (~1s Android 12–15 wakeup even when app is frozen/closed) |
| **GitHub** | Free Public Repo | Repo: `ChihChiu29/games2`<br>OTA: `https://raw.githubusercontent.com/ChihChiu29/games2/main/stepparty/ota/v4/`<br>APKs: `https://github.com/ChihChiu29/games2/releases` | Hosts OTA JS bundles (`manifest.json` + `index.android.bundle`), banner sprites/postcards, and Android APK releases (auto-pruned to latest 3) |

---

## 2. Local Secret Files (Gitignored — Never Commit)

All sensitive files are excluded via `stepparty/.gitignore`:

| Local Path | Used By | Notes |
|---|---|---|
| `stepparty/src/android/app/google-services.json` | Gradle / Android APK build | Connects APK to Firebase project `stepparty-30207` |
| `stepparty/firebase/service-account.json` | Python admin tools & Cloudflare Worker secret | Used by `publish_ota_bundle.py`, `publish_gacha_season.py`, `deploy_firestore_rules.py`, etc., and uploaded as Cloudflare secret `FIREBASE_SERVICE_ACCOUNT_JSON` |
| `stepparty/firebase/github_token.txt` | `tools/publish_github_release.py` | GitHub PAT for creating/updating/pruning `stepparty-v*` releases |
| `~/.config/.wrangler/` | `npx wrangler` | Cached Cloudflare OAuth login session on this Linux host |

---

## 3. Firestore Live Config (`appConfig/*`) & Maintenance

### Live Control Documents
- **`appConfig/ota`** — Real-time click-to-update banner signal (listened to live by the app):
  - Fields: `bundleVersion`, `minNativeVersionCode`, `changelogEn`, `changelogZh`, `latestNativeVersionCode`, `latestNativeVersionName`, `updatedAtMs`.
  - Updated automatically by `tools/publish_ota_bundle.py`.
- **`appConfig/push`** — Server-driven FCM push relay config (zero hardcoded URLs in APK):
  - Field: `relayUrl` = `https://pawparty-fcm-relay.chih-chiu-91.workers.dev`
  - **Disable FCM push anytime:** Delete `appConfig/push` in Firebase Console (app falls back silently to Firestore listeners + 15-min `StepSyncWorker`).
- **`appConfig/android`** — Optional legacy APK update override (GitHub Releases is primary since `v3.4`).

### Firestore Security Rules & TTL Cleanup
```bash
# Deploy firebase/firestore.rules to Firebase:
python3 stepparty/tools/deploy_firestore_rules.py

# Configure native Firestore TTL policies (14-day transit postcards, 180-day inactive player data):
python3 stepparty/tools/configure_firestore_ttl.py

# Monthly manual TTL cleanup (dry-run first, then live):
python3 stepparty/tools/cleanup_expired_firestore.py --dry-run
python3 stepparty/tools/cleanup_expired_firestore.py
```

---

## 4. Cloudflare Worker (FCM Push Relay)

Source lives in `stepparty/tools/fcm-relay-worker/` (`worker.js`, `wrangler.toml`, `README.md`).
- Verifies caller's Firebase Auth ID token (RS256 against Google's Firebase JWKS).
- Verifies caller & every target are members of `rooms/{roomId}/members/{uid}`.
- Looks up target FCM token from `rooms/{roomId}/members/{uid}` (fallback: `users/{uid}.fcmToken`) and sends high-priority FCM HTTP v1 data pushes.

### Common Worker Commands
```bash
cd stepparty/tools/fcm-relay-worker

# Deploy code changes to worker.js:
WRANGLER_HIDE_BANNER=true npx --yes wrangler deploy

# Rotate / re-upload Firebase service account secret:
WRANGLER_HIDE_BANNER=true npx --yes wrangler secret put FIREBASE_SERVICE_ACCOUNT_JSON < ../../firebase/service-account.json

# Stream live worker logs while testing:
WRANGLER_HIDE_BANNER=true npx --yes wrangler tail

# Health check (should return {"ok":true,"service":"pawparty-fcm-relay"}):
curl -sS https://pawparty-fcm-relay.chih-chiu-91.workers.dev
```

*(SSH login tip: If `wrangler login` is ever needed over SSH, open the OAuth URL in your local browser, click Allow, then `curl` the resulting `http://localhost:8976/oauth/callback?...` URL on this Linux machine.)*

---

## 5. Versioning, Builds & Releases

### Split Versioning Scheme (since `v4.10`)
- **`stepparty/VERSION`** — **App Shell (Android APK)** version (`4.x`, e.g., `4.29`, Android `versionCode` in `src/android/app/build.gradle.kts`, e.g., `93`).
- **`stepparty/CONTENT_VERSION`** — **Content Patch (OTA JS Bundle)** version (`1.x`, e.g., `1.39`).
- **Rule:** Prefer server-driven config → OTA Content Patch → APK rebuild last.

### Instant OTA Content Patch (Zero APK Reinstall)
```bash
# 1. Visual smoke test (7 screenshots via react-native-web + Playwright):
cd stepparty/src/rn && node preview/run_visual_test.mjs

# 2. Bundle OTA & update stepparty/ota/v4/manifest.json (use --skip-firestore until pushed to GitHub!):
python3 stepparty/tools/publish_ota_bundle.py \
  --version <CONTENT_VERSION> \
  --min-native-code 74 \
  --en "English changelog" \
  --zh "中文更新說明" \
  --skip-firestore

# 3. Commit & push stepparty/ota/v4/ to origin/main FIRST, then push Firestore signal:
python3 stepparty/tools/publish_ota_bundle.py \
  --version <CONTENT_VERSION> \
  --min-native-code 74 \
  --en "English changelog" \
  --zh "中文更新說明"
```

### Full Android APK Release
```bash
# 1. Build signed & aligned APK (runs tsc, Metro bundle, unit tests, zipalign, apksigner):
cd stepparty && ./build.sh
# Output: stepparty/release/stepparty_v<VERSION>.apk (gitignored)

# 2. Verify 3-way SHA-256 (APK bundle == assets bundle == OTA bundle == manifest.json):
sha256sum stepparty/src/android/app/src/main/assets/index.android.bundle stepparty/ota/v4/index.android.bundle
unzip -p stepparty/release/stepparty_v<VERSION>.apk assets/index.android.bundle | sha256sum
grep '"sha256"' stepparty/ota/v4/manifest.json

# 3. After independent QA passes + git push origin main, publish APK to GitHub Releases (keeps latest 3):
python3 stepparty/tools/publish_github_release.py --version <VERSION> --notes "Release notes..."
```

*(Gradle uses low-memory limits in `src/android/gradle.properties` and `--no-daemon --max-workers=2` in `build.sh` to avoid OOM on 8 GB hosts.)*

---

## 6. Gacha Banners, Promos & Admin Tools

### Archived Banners (`stepparty/banners/`)
| Folder | Theme | Skins / Souvenirs |
|---|---|---|
| `2026-12-pusheen-cats/` | 🐱 Chubby Tabby Party (**Active `2026-12`**) | 12 / 12 |
| `2026-12-corner-pals/` | 🍡 Cozy Corner Pals (Archived) | 12 / 12 |
| `2026-12-santa-fluffy/` | 🎅 Santa & Fluffy Party (Archived) | 16 / 16 |
| `starters/` | 🐾 Starter Pets (Always active) | 8 / 8 |

### Admin Scripts (`stepparty/tools/`)
```bash
# Switch or publish a Gacha banner live (zero APK rebuild; push banner assets to GitHub main FIRST):
python3 stepparty/tools/publish_gacha_season.py stepparty/banners/<banner-id>/season.json --dry-run
python3 stepparty/tools/publish_gacha_season.py stepparty/banners/<banner-id>/season.json

# Per-user ticket step-cost promo override (or --clear to restore global cost):
python3 stepparty/tools/set_user_promo.py --name <displayName> --steps-per-draw 5000

# Grant bonus Gacha pulls to a player:
python3 stepparty/tools/grant_bonus_tickets.py --name <displayName> --tickets 1

# Other utility scripts:
#   tools/slice_stickers.py           — slice 256x256 right-facing pet sprite sheets
#   tools/generate_bgm_midi.py        — regenerate res/raw/bgm_walk.mid walking BGM
#   tools/restore_weekly_steps_1x.py  — one-off migration script (v3.38)
```

---

## 7. Key Architecture & Git Milestones
- **`pawparty-golden-v3` (git tag, `v3.57`):** Last pure Jetpack Compose Android version before the React Native shell migration.
- **`v4.0`:** Migrated to React Native + Hermes native shell with SHA-256 verified GitHub OTA JS updates and automatic crash-loop rollback.
- **`v4.10`:** Split App Shell versioning (`VERSION` `4.x`) from Content Patch OTA versioning (`CONTENT_VERSION` `1.x`).
- **`v4.18`–`v4.20`:** Full architecture alignment with `design_principle.md` & `design.md` (strict 4-channel isolation, persistent `GlobalHeader`, single-modal `DialogHost`, unified `NotificationCenter`, offline-first local steps).
- **`v4.29` (`#93`) / Content `v1.39`:** Free-tier Cloudflare Worker FCM Push Relay + full notification/background listener pipeline hardening.
- **`v4.31` (`#95`) / Content `v1.40`:** Generic Native Platform Bridge (`GenericPlatformBridge.kt` + `platformBridge.ts` + OTA `chatService.ts`) exposing Firestore CRUD/Query/Listen, Auth, FCM Push (custom `title`/`body`), OS Notifications, KV storage, Steps, & Widget to OTA JS; deleted ~6,100 lines of dead v3 Compose UI.
