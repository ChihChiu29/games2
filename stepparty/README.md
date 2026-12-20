# StepParty

Weekly group walking progress tracker for Android powered by **Firebase (Spark Free Tier: Cloud Firestore + Anonymous Auth)** — zero server to host, works anywhere over the internet, with cute LINE/WeChat/Messenger sticker-style animated runners, cycling rank & custom speech bubbles, Sunday 00:00 Taiwan time (`Asia/Taipei`, UTC+8) weekly reset, and 2-year daily step history.

## Features
- **Free Cloud Sync (Firebase Spark Tier):** Uses **Firebase Anonymous Auth** (no login screen!) + **Cloud Firestore** (real-time room updates, zero cold starts, no credit card needed).
- **Cute animated sticker icons + 1:1 custom photo cropper:** 8 bundled 2-frame kawaii animal runners (`shiba`, `cat`, `bunny`, `panda`, `duck`, `frog`, `bear`, `penguin`) plus in-app 1:1 square cropper (with EXIF orientation support) stored as a compact `160×160` WebP Base64 sticker with animated running legs.
- **Room Play Mode (Real-Time):** Displays all room members sorted alphabetically, with competition rank badges (`#1`, `#2`, ...), proportional race tracks, running animations, and cycling speech bubbles (rank-based lines + up to 5 custom messages per player).
- **Sunday 00:00 TW Reset:** Buckets daily step records by `Asia/Taipei` (`Sunday 00:00` – `Saturday 23:59:59`). Stale members from previous weeks automatically display `0` steps at Sunday 00:00 TW.
- **Step Sources:** Android Health Connect primary, with `Sensor.TYPE_STEP_COUNTER` hardware fallback and hourly `WorkManager` background sync.
- **Histories:** Past weeks' room rankings & weekly totals, plus a **self-only** interactive daily step chart covering up to 2 years (730 days), enforced by Firestore Security Rules.

## One-Time Firebase Setup (Free Spark Plan, ~2 Minutes)
1. Go to [Firebase Console](https://console.firebase.google.com/) and create a new project (Spark free tier — no credit card required).
2. Enable **Authentication → Sign-in method → Anonymous**.
3. Enable **Firestore Database → Create database** (Production mode), then paste the contents of `firebase/firestore.rules` into **Firestore → Rules** and click **Publish**.
4. In **Project Settings → Your apps → Add Android app**, register package name **`com.stepparty.app`**, download **`google-services.json`**, and place it at:
   ```
   stepparty/src/android/app/google-services.json
   ```
5. Build the APK:
   ```bash
   cd stepparty
   ./build.sh
   # Output: stepparty/release/stepparty_v3.28.apk
   ```
*(Gradle is configured with low-memory limits in `src/android/gradle.properties` and `--no-daemon --max-workers=2` to avoid OOM kills on 8 GB hosts.)*

## Changelog
- **v3.28:** Milestone 3 (Postcards, 5♥ Souvenirs & Party Showoff): added 5th **Postcards** tab with unread badge, send album photos (`480×320` WebP) or 6 premade scenic postcards auto-framed for the current banner using any unused pet as messenger, animated messenger delivery dialog (`✉️`), automatic one-time **5-Heart Souvenir Postcards** (kept forever even if hearts decay), and up to **3 tappable Showoff Postcard thumbnails** displayed under each player's race track on the Party tab. Updated & deployed `firebase/firestore.rules`.
- **v3.27:** Fixed Firestore deep-merge bug in `saveGachaUserState()` by using `SetOptions.mergeFields(doc.keys.toList())` so consuming the last snack of any food type cleanly removes it from `foodInventory` (while still preserving server-only fields like `stepsPerDrawOverride`).
- **v3.26:** Milestone 2 (Snacks & Hourly Foraging): added 16 themed foods across 4 rarities (`+0.1♥` to `+0.8♥`), passive hourly foraging for all `>= 3.0♥` pets (runs on app open, `ON_RESUME`, and a 1-hour foreground ticker; ~1 food/week for Common and higher for Rare/Epic/Legend), "Pets Found Snacks!" popup dialog, collapsible **🎒 Snacks Bag** inside the Gacha/Pets tab, and 1-tap snack feeding inside `PetCareDialog`.
- **v3.25:** Hardened Milestone 1 Pet Care: ensured `gachaState`/`petHearts` loads from Firestore before computing Party step boost on cold launch, guarded & debounced `pokePet()` Firestore saves (600ms debounce, zero writes at daily cap), re-synced Party boost immediately on `equipAvatarImmediate()`, and capped active floating heart particles at 16.
- **v3.24:** Milestone 1 of Pet Care & Guide: added tap-to-inspect **PetCareDialog** with cute squishy bounce + rising heart/sparkle particles + speech reactions on poke (`+0.02♥`, max `+0.25♥/day`), 0–5 heart affection meter (starter pets start at `3.0♥`, new Gacha pets start at `0.0♥`, `+1♥` per `10,000` walked steps, `-0.1♥/day` decay above `3.0♥`), Party Race step boost/penalty (`-20%` to `+20%` with live badge on Party tab while keeping personal History raw steps untouched), and a localized collapsible **"📖 How StepParty Works"** guide in Settings.
- **v3.23:** Fixed locked Gacha silhouette (`輪廓`) regression in `RunningSticker`: prioritized local bundled drawables before remote `AsyncImage` URLs (instant offline rendering) and switched silhouette tinting from `BlendMode.SrcIn` to an alpha-preserving `ColorFilter.colorMatrix` so locked silhouettes render crisply on both bundled and remote-URL banners across all Android GPUs.
- **v3.22:** Made `claimWeeklyWinnerRewards` Firestore transaction legacy-migration-aware (`spentSteps` check) so un-migrated pre-v3.21 docs can never resurrect already-spent legacy `bonusTickets` when claiming a weekly win.
- **v3.21:** Refactored Gacha currency to **`spentSteps` / `remainingSteps`** ("steps is the only currency") so promotional `stepsPerDraw` changes only apply to unspent remaining steps and never retroactively multiply past spent steps; switched active `2026-12` banner to **🐱 Chubby Tabby Party** (12 Pusheen-style right-running cats, archived in `stepparty/banners/2026-12-pusheen-cats/`, 96 total bundled frames).
- **v3.20:** Switched active `2026-12` banner to **🍡 Cozy Corner Pals** (12 Sumikko-style right-running pastel critters, 24 new frames = 72 total bundled frames) with `stepsPerDraw = 5,000`, structured all banners into `stepparty/banners/` (archiving `2026-12-santa-fluffy` for 1-command restoration), added per-user `stepsPerDrawOverride` promo support (`tools/set_user_promo.py`), and enabled rarity glow (`光暈`) on remote-URL banners too.
- **v3.19:** Polished the Party tab: sorted players by rank (`#1` first with alphabetical tie-breaker), added ~20% headroom to the right of the #1 player's running track (`leader * 1.25`), and redesigned the top Room Header card with a warm sunrise gradient, runner badge, circular icon controls, and clean info pills.
- **v3.18:** Restored 4-tier Gacha rarity (`Common`, `★ Rare`, `★★ Epic`, `★★★ Legend`) across `2026-12` with persistent stars in unlocked skin names, distinct pastel gradient card backgrounds, colored text & borders, and luminous radial halos (`光暈`) behind Rare/Epic/Legend characters on both the Gacha grid and the live Party race track.
- **v3.17:** Equalized all 16 Gacha skins in `2026-12` to uniform drop probability (`weight = 10`, removed uneven rarity tiers/badges from Gacha Reveal), and flipped the 4 left-facing critters (`Mochi Puff`, `Sky-Ear Kitty`, `Butter Bunny`, `Fluffy Glider`) horizontally so all 24 animated characters consistently run to the right.
- **v3.16:** Hardened weekly winner reward claiming with an atomic Firestore `runTransaction` (only mutates `bonusTickets`/`claimedWinWeeks`/`updatedAt`) and serialized `loadGachaData()` / `drawGacha()` via a `Mutex` to eliminate any concurrent claim/draw race condition.
- **v3.15:** Replaced the Gacha horizontal filter chips with vertically stacked, collapsible group cards (`2026-12` → `Unlocked` → `Starter & Custom Photo` → `Past Seasons`) so every group is immediately visible while scrolling, and added automatic **+1 Gacha pull** reward for each `#1` weekly room winner (requires >= 2 active walkers, ties both win, auto-claimed once per week via `claimedWinWeeks`).
- **v3.14:** Fixed cold-launch BGM race condition in `BgmPlayer` (waits for persisted `bgmEnabled` preference before starting playback so muted users never hear an audio blip) and hardened `AssetFileDescriptor` cleanup with `.use`.
- **v3.13:** Added 8 new Chiikawa-style squishy pastel animated critters (`Mochi Puff`, `Sky-Ear Kitty`, `Butter Bunny`, `Fluffy Glider`, `Cape Otter`, `Chestnut Bun`, `Fluffy Lion`, `Mint Pajama`) to the `2026-12` season (16 total skins with balanced drop weights), added `bonusTickets` support for gift pulls, and added cozy looping MIDI walking background music (`res/raw/bgm_walk.mid`) with a persistent 1-tap mute/unmute toggle on the Party header.
- **v3.12:** Moved cached APK verification (`findCachedApkForUpdate`) and cache cleanup (`cleanupCachedUpdates`) off the main thread onto `Dispatchers.IO`, and hardened cached APK version validation against blank/unparseable `versionName`.
- **v3.11:** Reuses an already-downloaded versioned APK (`cacheDir/updates/stepparty_vX.Y.apk`, verified via `PackageManager.getPackageArchiveInfo`) instead of re-downloading from GitHub when retrying install after granting "Allow from this source" (and preserves it across the permission-toggle process restart, cleaning up once upgraded).
- **v3.10:** Added once-per-day `ON_RESUME` update check with persisted local update reminder state, a slim top update banner across all 4 tabs (auto-clears after upgrading), and automatic cleanup of previous cached APKs both on startup and right before downloading a new update.
- **v3.9:** Fixed point-line chart tap coordinate mapping (`padX` + `roundToInt()`) so tapping any point including today (rightmost point) selects the exact nearest day.
- **v3.8:** Split **Gacha & Icons** into its own dedicated 4th bottom navigation tab (with live ticket badge: `Party` · `Gacha` · `History` · `Settings`) and replaced the bar chart with a unified point-line time-series plot across all ranges (`1W` – `2Y`).
- **v3.7:** Tuned Gacha to **20,000 lifetime steps per ticket** (with `peakLifetimeSteps` safeguard so tickets never decrease after 2-year daily pruning) and added scrollable category filter chips (`Current Season`, `⭐ Unlocked`, `🐾 Starter`, plus past seasons) on the **Icons & Gacha** tab.
- **v3.6:** Sped up character speech-bubble rotation to 2.8 seconds (down from 4.2s) with a snappier 0.5–1.85s initial stagger.
- **v3.5:** Fixed null `"body"` JSON handling (`contentOrNull`) and removed redundant second GitHub Releases API request in `checkForUpdates`.
- **v3.4:** Auto-updater now checks **GitHub Releases directly** (`ChihChiu29/games2` `stepparty-v*` releases) on launch and in Settings—no manual Firestore script needed when publishing new APKs (keeps Firestore `appConfig/android` as optional override).
- **v3.3:** Hardened `AppUpdater` redirect handling (`instanceFollowRedirects = false`, relative HTTPS redirect resolution, leak-safe disconnect) and surfaced real network/Firestore errors on manual "Check for Updates".
- **v3.2:** Added **In-App Auto-Updater** (`AppUpdater.kt` + `FileProvider` + Firestore `appConfig/android`): automatically checks for newer versions on launch (and via Settings → Check for Updates), shows localized changelog, downloads the GitHub Release APK over HTTPS with a live progress bar, and launches Android's in-place installer. Added `tools/publish_app_update.py`.
- **v3.1:** Fixed locale-safe ASCII formatting (`Locale.US`) for Firestore `gachaSeasons/{yyyy-MM}` document lookups.
- **v3.0:** Added **Monthly Server-Driven Gacha + Dedicated Icon Picker Tab**:
  - **10,000 lifetime steps = 1 Gacha Ticket** with Star Dust pity (3 duplicates = guaranteed NEW unowned skin!).
  - **December 2026 Theme — Santa Party (`2026-12`):** 8 brand-new cute 2-frame animated Santa running skins (`Santa Shiba`, `Reindeer Bunny`, `Elf Calico`, `Snow Panda`, `Gift Duckling`, `Xmas Tree Frog`, `Candy Cane Bear`, `Santa Penguin`).
  - **Settings → Icons & Gacha tab:** Shows full-color animated icons for unlocked skins and crisp alpha-preserving **silhouettes (`輪廓`)** with a lock badge for unowned skins, plus a Gacha Reveal dialog and 1-tap Equip.
  - **Server-driven monthly seasons:** Reads `gachaSeasons/{yyyy-MM}` from Cloud Firestore (supports remote PNG frame URLs via Coil with zero APK updates needed); includes `tools/publish_gacha_season.py` and `gacha_seasons/2026-12/season.json` for monthly cron publishing, plus updated `firebase/firestore.rules`.
- **v2.5:** Fixed `PlayScreen` header layout so the week date & reset countdown span full card width underneath the title/language/refresh row (eliminating empty vertical gaps and narrow wrapping), switched `LocalStrings` to `compositionLocalOf` for smooth in-place language switching, and added singular `"1 player"` grammar.
- **v2.4:** Fixed `PlayScreen` header layout so `roomTitle` ellipsizes cleanly without squeezing the player-count badge next to the language toggle, updated `SetupScreen` default sample messages on live language switch, and normalized `FirebaseRepository` error messages to English.
- **v2.3:** Added full English & Chinese localization — defaults to English, auto-selects Chinese on Chinese-locale devices (`zh`), and adds a persistent globe language-toggle button (`EN` / `中文`) in Setup, Party, and Settings (including localized rank speech bubbles, animal labels, charts, and prompts).
- **v2.2:** Bundled live Firebase configuration (`stepparty-30207` via `google-services.json`, gitignored) into the release APK.
- **v2.1:** Fixed DataStore/ViewModel race condition on onboarding and room switching, ordered Firestore `weekEntries` query descending with retention bounds so newest weeks are never truncated, enforced `userId == request.auth.uid` on room member writes (and always use `doc.id` in `parseMember`), and disabled cleartext HTTP traffic.
- **v2.0:** Migrated from local FastAPI server to **Firebase (Cloud Firestore + Anonymous Auth)** on the free Spark tier:
  - Real-time Play Mode room sync via Firestore snapshot listeners.
  - Self-only 2-year (730-day) daily step history stored in per-year Firestore docs (`users/{uid}/stepYears/{year}`, max 3 reads for 2 years) with monotonic `MAX` merging.
  - Compact `160×160` WebP Base64 custom 1:1 avatars (no Firebase Storage / Blaze plan required).
  - Removed Server URL UI; added `firebase/firestore.rules` and JVM unit tests (`TwTimeAndRankingTest`).
- **v1.1:** Low-memory OOM-safe Gradle settings, monotonic step sync, white-gap sticker re-slicing, EXIF cropper rotation, URL encoding, and UI polish.
- **v1.0:** Initial release with local FastAPI + SQLite server and Jetpack Compose Android app.
