# PawParty Architecture & Feature Design (`design.md`)

> **MANDATORY PRE-READ:** Before modifying this document or implementing any feature/refactor, **read [`design_principle.md`](./design_principle.md) first**. Every section below must conform to those principles.

This is a living design document for **PawParty / 爪步派對** (`com.stepparty.app`, currently **App Shell `v4.35` `#99` / Content `v1.73`**) and reflects the actual implemented architecture.

---

## 1. Data Channeling Map

Every state domain in PawParty is classified into one of the four channels defined in `design_principle.md`:

### 1.1 Local-Only (Device Authority)
| Data | Storage | Notes |
|---|---|---|
| Language (`en` / `zh-TW` / `ko`), BGM toggle, profile cache | `UserPreferences` (DataStore) | Instant UI apply, persisted locally. |
| Last-seen Weekly Recap week | `pawparty_recap_prefs` | Prevents re-showing Sunday recap. |
| Notified OS alert IDs (`notified_ids_csv`) & `last_seen_chat_ms` | `pawparty_notify_prefs` | Comma-sanitized dedup (200 IDs) + unread chat counter. |
| OTA Key-Value Storage (`PlatformBridge.kv`) | `pawparty_ota_kv` | Isolated local prefs owned by OTA JS. |
| Home Screen Widget snapshot + cached remote pet sprites | `pawparty_widget_prefs` + `filesDir/widget_pet_cache*.png` | Instant main-thread widget rendering. |
| Local Postcard Album (`received` / `sent` baked WebP + metadata) | `LocalPostcardStore` (`filesDir/postcards/`) | Persisted on phone (up to 1,000 cards). |
| Health Connect raw daily steps cache (`latestLocalStepsByDate`) | In-memory + `UserPreferences` | Instant offline rendering; 10s foreground local-only ticker (`MainActivity`). |

### 1.2 Client → Firebase (One-Way Push, Local-First)
| Data | Local First | Cloud Target | Notes |
|---|---|---|---|
| **My Daily Steps** (`Health Connect` primary, `TYPE_STEP_COUNTER` fallback only if HC unavailable) | Read HC → immediately update Party card, Daily Chart, Walk Streak & Home Widget (`applyLocalStepsToUi`). | `users/{uid}/stepYears/{year}` + `rooms/{roomId}/members/{uid}` | Works 100% offline. Stale Firestore cache snapshots pass through `mergeLocalStepsIntoRoom` and **cannot** overwrite fresher local steps. |
| **My Profile & FCM Token** (name, equipped 1–3 pets, custom bubbles, showoff postcard IDs, `fcmToken`) | Save to `UserPreferences` & UI immediately. | `users/{uid}` + `rooms/{roomId}/members/{uid}` | Async push when online; `fcmToken` uses `.update()` on member doc to avoid ghost docs. |
| **Outgoing Social Actions** (Group Chat posts, emoji reactions, 1-line replies + implicit reply notifications, cheers, snack gifts, kick votes) | Optimistic UI / toast feedback via `NotificationCenter`. | `rooms/{roomId}/bulletin/{postId}`, `rooms/{roomId}/socialEvents/{id}`, `rooms/{roomId}/kickVotes/{targetUid}`, `rooms/{roomId}/kicks/{targetUid}` | Atomic `db.runTransaction` (`PlatformBridge.fs.atomicUpdate`) for chat replies/reactions & server-atomic `arrayUnion`/`arrayRemove` for kick votes; Group Chat posting/replies/reactions/deletes (`ChatService`), daily cheers & vote-to-kick (`SocialService`) run in OTA JS via `PlatformBridge` (`fs.*`, `kv.*`, `push.send`) with legacy fallback on pre-`v4.31` shells. |

### 1.3 Firebase → Client (Server-Driven, Read-Only)
| Data | Source | Delivery | Notes |
|---|---|---|---|
| **OTA & App Shell metadata** | `appConfig/ota` + GitHub Releases | Real-time Firestore listener + 15-min resume check | Click-to-update banner only (never auto-updates). |
| **FCM Push Relay URL** | `appConfig/push` (`relayUrl`) | Cached 10-min Firestore read | Zero hardcoded URLs in APK; delete doc to disable push relay. |
| **Monthly Gacha Season** (`skins`, `foods`, `stepsPerDraw`, frame theme) | `gachaSeasons/{yyyy-MM}` | Fetch on launch/sync | Fully server-driven; zero APK rebuild for new banners. |
| **Friends' Room State** (members, weekly podiums, Group Chat feed, co-op goal, kick vote counts) | `rooms/{roomId}/*` | Auto-reconnecting Firestore listeners (`observeRoomCurrent`, `observeRoomBulletin`, `observeKickVotes`) | Read-only view of friends; merged with local steps for `self`. |
| **Incoming Social Events & Transit Postcards** | `rooms/{roomId}/socialEvents`, `rooms/{roomId}/postcards` | 3-layer delivery (FCM ~1s push, real-time Firestore listeners, 15-min `StepSyncWorker`) | Deduplicated locally via `pawparty_notify_prefs`. |
| **Kick Notice & 7-Day Cooldown** | `rooms/{roomId}/kicks/{uid}` | Real-time listener (`observeMyKickNotice`) | Enforced in `firestore.rules`. |

### 1.4 Bidirectional (Synced State with Conflict Rules)
| Data | Client Mutations | Server Mutations | Conflict Rule |
|---|---|---|---|
| **`gachaState`** (`users/{uid}/gacha/state`) | Walking hearts, poking, feeding, foraging, gacha rolls, 5♥ souvenir claims. | Admin compensation pets, bonus tickets, `stepsPerDrawOverride`. | Never write before `loadedFromServer == true`; atomic monotonic Firestore transaction unions unlocked skins & keeps `max(peakLifetimeSteps)`. |
| **Transit Postcards** (`rooms/{roomId}/postcards/{id}`) | Sender creates transit doc; recipient accepts/declines & deletes transit doc. | 14-day TTL cleanup (`cleanup_expired_firestore.py`). | Recipient acceptance saves locally first, then deletes Firestore transit payload. |

---

## 2. Tabs & Persistent Shared App Chrome

### 2.1 Global Persistent Top Bar (`GlobalHeader.tsx`)
Rendered once above all 5 tabs:

```
┌──────────────────────────────────────────────────────────┐
│ 🐾 PawParty  [v4.34 · 1.46]          [EN/中/한] [🎵] [↻] │
├──────────────────────────────────────────────────────────┤
│ [Global Banner Slot — 1-line marquee: OTA/APK/Off/Tips]  │
├──────────────────────────────────────────────────────────┤
│                  Active Tab Screen Content               │
├──────────────────────────────────────────────────────────┤
│   🏃 Party   |   🐾 Pets   |   💬 Chat   | 📊  |  ⚙️     │
└──────────────────────────────────────────────────────────┘
```

- **Left:** App brand (`🐾 PawParty`) and compact split-version pill (`v4.34 · 1.46`).
- **Right (Persistent across all 5 tabs, min 34dp pills + hitSlop):**
  - **Language Toggle (`EN → 中文 → 한국어 → EN`)** — cyclic 3-language toggle backed by `src/rn/src/i18n.ts`.
  - **BGM Toggle (`🎵/🔇`)** — backed by thread-safe stop/release `BgmPlayer`.
  - **Sync Button (`↻`)** — triggers offline-first local Health Connect read + Firebase sync, shows `⏳` while syncing.

### 2.2 Clean Tab Responsibilities (5 Tabs)
Each tab lives under `src/rn/src/tabs/`:

1. **`PartyTab.tsx` (`🏃 Party`)** — Room card + countdown + Today's Steps (`☀️`) + Health Connect chip, weekly co-op goal, race track with 1–3 walking pets parade (`👑 Lead ×1.5` boost + companion squad up to `+45%`), medals (`👑🥈🥉`), walk streaks (`🔥 Xd`), today's steps on every player card, up to **5** pinned showoff postcards, tapping own pet → `PetCareDialog`, tapping friend's pet → `FriendVisitDialog` (3-pat Cheer + anonymous vote-to-kick).
2. **`PetsTab.tsx` (`🐾 Pets`)** — 3 subtabs using shared `<PetTile>` (`✓1`/`✓2`/`✓3` squad badges): **Pets (`🐾 圖鑑`)**, **Gacha (`🎁 扭蛋`)** (monthly banner + `🔥 +5%` featured roster), **Snacks (`🍓 點心`)** (bag + walking-accelerated foraging `+1h / 2,000 raw steps`).
3. **`SocialTab.tsx` (`💬 Chat`)** — Subtabs: **Group Chat (`💬 群聊`)** (500-message cap, persistent 1-tap bottom composer with auto-scroll, `@`/`＠` tagging, implicit reply-thread notifications, emoji reactions, `ConfirmDialog`-guarded deletes via OTA `ChatService` + `PlatformBridge`, on-the-fly postcard attach) & **Postcards (`✉️ 明信片`)** (unified timeline, multi-recipient pan & zoom composer, `PostcardViewerDialog`).
4. **`HistoryTab.tsx` (`📊 History`)** — Defaults to **My Daily Steps (`📊 我的每日步數`)** (`DailyStepsChart`, works offline for recent days) + **Weekly Ranks (`🏆 每週排名`)** with pet icons & medals.
5. **`SettingsTab.tsx` (`⚙️ Settings`)** — Quick Guide → Avatar & Health Connect → **Profile & Room** (with one-tap Share Room ID) → **Notifications** (status + Enable / Test card) → **Background Step Sync** (On/Off toggle + `15m`/`30m`/`1h`/`3h` interval + Health Connect background access shortcut, driven via `PlatformBridge.work`/`perm`/`system`) → **Versions & Updates** (outline manual check buttons; coral CTA when update is available).

---

## 3. Standalone Dialog System (`AppDialog` + `DialogHost`)

### 3.1 `<AppDialog>` Visual Template (`src/rn/src/components/AppDialog.tsx`)
Every dialog renders through `<AppDialog>`: rounded `24px` cream surface, header with icon + title + close button, `KeyboardAvoidingView` + `ScrollView` body, standardized footer actions, hardware Back support. Raw OS `Alert.alert` is prohibited.

### 3.2 `<DialogHost>` Real Dialog Stack (`src/rn/src/dialogs/DialogHost.tsx`)
Renders **one** root `<Modal transparent animationType="fade">` containing all active dialogs in stack order, with `ToastOverlay` rendered inside the modal when any dialog is open so Android toasts never hide behind dialogs.

### 3.3 Standalone Dialog Catalog (`src/rn/src/dialogs/`)
| File / Dialog | Purpose | Entry Points |
|---|---|---|
| `PetCareDialog.tsx` | Inspect pet, animated poke (`+0.02♥`, max `+0.25♥/day`, silent bounce at cap), feed snack, equip/squad toggle, heart boost rules. | Party tab (own pet), Pets Collection, Gacha Reveal. |
| `FriendVisitDialog.tsx` | 3-pat playful cheering (`🐾🐾○ (2/3)` → `+0.1♥` daily Cheer), view streak, anonymous vote-to-kick. | Party tab (any friend's pet). |
| `PostcardDialogs.tsx` (`PostcardComposerDialog`, `PostcardDeliveryDialog`, `PostcardViewerDialog`, `MomentComposerDialog`) | Pick photo → pan/zoom/crop (`PostcardPhotoCropper`) → banner frame → messenger pet → bake standalone WebP; animated delivery accept/decline; full-size viewer with Save to Gallery, Pin up to 5 Showoffs, Delete. | Social → Postcards, Social → Chat attach, Party Showoff tap, auto-pushed on any tab on delivery. |
| `EventDialogs.tsx` (`GiftSnackDialog`, `GachaResultDialog`, `WeeklyRecapDialog`, `ForageDropsDialog`, `SocialInboxDialog`, `KickedDialog`) | Gift snack to a friend, Gacha reveal, Sunday weekly podium recap, foraging snack drops, received cheers/snacks/mentions inbox, anonymous room kick notice. | Pets → Snacks / Gacha or auto-pushed on **any tab** via `DialogHost`. |
| `ConfirmDialog.tsx` | Standardized confirmation / info / error alert (replaces raw `Alert.alert`). | Update results, Delete post/reply/postcard, Kick vote confirm. |

---

## 4. Unified Notification System

### 4.1 In-App `NotificationCenter` (`src/rn/src/notifications/NotificationCenter.tsx`)
Single API used everywhere in RN JS (`notify.toast(...)`, `notify.setBanner(...)`, `notify.dismissBanner(id)`):

| Tier | Component | Behavior | Examples |
|---|---|---|---|
| **Tier 1: Toast** | `ToastOverlay` | Ephemeral pill (2–3s); renders inside `DialogHost` modal when a dialog is open so it's never occluded. | Poke/pat feedback, post deleted, reply/reaction error. |
| **Tier 2: Global Banner** | `GlobalBannerSlot` | Strictly 1-line (`36px`) bar with smooth left-right marquee (`BannerMarqueeText`), priority-ordered: OTA (`100`) > App Shell (`90`, direct 1-tap APK install with `%` progress) > Explicit native `isOffline` amber banner (`85`) > Native error (`80`) > Rotating bite-size Tips (`20`, auto-hides 18s). | Updates, offline status, sync warnings, tips. |
| **Tier 3: Immediate Dialog** | `DialogHost` stack | Stacked above any open dialog on **any tab**. | Incoming Postcard delivery, 5♥ Souvenir, Weekly Recap, Gacha Reveal, Kicked Notice. |

### 4.2 Android OS Notifications ($0 Free Tier — 3-Layer Push + Listener + Periodic Check)
To deliver ~1-second OS notifications at $0/month (Firebase Spark + Cloudflare Workers Free Tier):

1. **Notification Channels (`PawPartyNotificationHelper.kt`):**
   - `pawparty_social_v2` (`IMPORTANCE_HIGH`, `CATEGORY_MESSAGE`, `VISIBILITY_PUBLIC`): New postcard received, `@mentions`, implicit chat replies, shared chat photos, friend cheers (`+0.1♥`), gifted snacks, and generic OTA-driven `title`/`body` pushes.
   - `pawparty_pets` (Default): Pet found a snack while foraging.
   - `pawparty_updates` (Low): New Content Patch or App Shell available.
   - `pawparty_unread` (Low, silent): Unread Group Chat launcher icon badge counter (`setNumber()`).
2. **Three-Layer Event Delivery ($0/month):**
   - **Layer 1 — Instant ~1s FCM Push (`PawPartyMessagingService.kt` + Cloudflare Worker `tools/fcm-relay-worker/`):** Server-driven via `appConfig/push.relayUrl` (RS256 Firebase ID token + room-membership verified). Wakes Android 12–15 even when frozen by Cached Apps Freezer or force-closed; supports generic OTA-supplied `title`/`body` passthrough plus localized templates for legacy senders.
   - **Layer 2 — Real-Time Firestore Listeners:** Auto-reconnecting `addSnapshotListener`s (`postcards`, `socialEvents`) while the process is alive in background.
   - **Layer 3 — Periodic Fallback (`StepSyncWorker`, `WorkManager` `KEEP` every 15 min):** Queries unseen `postcards` + `socialEvents` when offline/missed; suppresses OS alerts when `isAppInForeground`.
3. **Strict Local Deduplication:**
   - Every notification ID (`postcard:<id>`, `social:<id>`, or OTA `dedupKey`) is recorded in `pawparty_notify_prefs` (`notified_ids_csv`, capped to last 200 IDs, comma-sanitized) so all 3 layers and foreground dialogs **never** double-notify the user.
4. **Deep-Link Tap Action:**
   - Tapping an Android OS notification launches `MainActivity` with an intent extra (`open_target = "postcard" | "social" | "pets"`), wired via `pendingOpenTarget` to navigate directly to Chat, Postcards, or Pets on both cold and warm launches.

---

## 5. Actual Codebase Layout (OTA RN + Generic Native Shell)

### 5.1 React Native OTA Bundle (`stepparty/src/rn/src/`)
```
stepparty/src/rn/src/
├── App.tsx                       # Thin composition shell (~360 lines): Providers + GlobalHeader + Banner + Tabs + Dialog Triggers
├── theme.ts                      # Colors, spacing, typography, radii, shared styles
├── i18n.ts                       # Centralized EN / ZH-TW / KO helper (t3)
├── types.ts                      # Shared TypeScript interfaces
├── nativeBridge.ts               # Legacy native bridge wrapper + GitHub fallback
├── platformBridge.ts             # Generic stable native platform SDK (Auth, Firestore CRUD/Atomic/Listen, Push, Notify, KV, Steps, Widget, Work, Perm, System, Clipboard, Haptics, Device, Audio)
├── state/
│   └── useChannels.ts            # Channel-isolated memoized state slices (§1: local, gacha, postcards, room, updates)
├── hooks/
│   ├── useRotatingTips.ts        # Low-priority (20) rotating gameplay tips banner
│   └── useUpdateOrchestrator.tsx # Auto-OTA on open/resume + App Shell banner & manual check orchestration
├── screens/
│   └── OnboardingScreen.tsx      # Brand-new user setup & starter pet picker
├── services/
│   ├── bannerOverrideService.ts  # Pure-OTA per-player/room banner override (appConfig/bannerOverrides) + pure weighted RNG draws
│   ├── chatService.ts            # OTA-controlled Group Chat post/reply/implicit-tag/reaction/delete (via platformBridge)
│   ├── chatOutbox.ts             # Offline-first pending chat queue (text + picture postcards) in PlatformBridge.kv with auto-flush
│   ├── coopGoalService.ts        # Fixed 150,000-step Weekly Room Co-op Goal progress & idempotent OTA reward claimer
│   ├── optimisticSync.ts         # 0ms optimistic action queue (isolated per-post reactions, replies, deletes, cheers)
│   ├── postcardService.ts        # Physical postcard ownership transfer & consumption (incl. 5♥ souvenirs)
│   └── socialService.ts          # OTA-controlled Daily Cheer (KV dedup + FCM) & Anonymous Vote-to-Kick (via platformBridge)
├── components/
│   ├── AppDialog.tsx             # Unified dialog shell template
│   ├── GlobalHeader.tsx          # Persistent top bar (brand, version, EN/中/한, 🎵/🔇, ↻)
│   ├── PetTile.tsx               # Shared pet tile (Exclusive, Unlocked, Banner, Starters)
│   ├── PetSprite.tsx             # Shared-clock animated pet sprite (pauses on AppState background)
│   ├── PostcardView.tsx          # Framed / baked postcard renderer
│   ├── PostcardPhotoCropper.tsx  # Interactive 1-finger pan + 2-finger pinch-zoom 3:2 cropper
│   ├── DailyStepsChart.tsx       # Interactive 7D/30D/90D/1Y/2Y step chart
│   └── CyclingSpeechBubble.tsx   # Rank + custom speech bubble rotators
├── notifications/
│   └── NotificationCenter.tsx    # Unified Toast + 1-line Marquee Global Banner context & renderer
├── dialogs/
│   ├── DialogHost.tsx            # Single-modal real dialog stack + openDialog/closeDialog API
│   ├── HowToPlayDialog.tsx       # 5-page illustrated tutorial dialog (closable anytime)
│   ├── PermissionSetupDialog.tsx # Auto-opening 3-core-permission setup checklist on open/resume
│   ├── PetCareDialog.tsx
│   ├── FriendVisitDialog.tsx
│   ├── PostcardDialogs.tsx       # Unified Composer + Delivery + Viewer dialogs
│   ├── EventDialogs.tsx          # Gacha + WeeklyRecap + Forage + SocialInbox + Kicked dialogs
│   └── ConfirmDialog.tsx
└── tabs/
    ├── PartyTab.tsx
    ├── PetsTab.tsx
    ├── PetParkPane.tsx           # Interactive 60fps Pet Park meadow (roaming pets, naps, emotes, treat toss)
    ├── SocialTab.tsx             # Thin subtab switcher (~77 lines)
    ├── social/
    │   ├── GroupChatPane.tsx     # Group Chat feed, @mentions, replies, reactions (uses ChatService)
    │   └── PostcardsPane.tsx     # Unified postcard timeline + composer launcher
    ├── HistoryTab.tsx
    └── SettingsTab.tsx
```

### 5.2 Native Android Shell (`stepparty/src/android/app/src/main/java/com/stepparty/app/`)
- **Generic Platform Bridge (`rn/`):** `GenericPlatformBridge.kt` (Auth, Firestore CRUD/Query/Atomic Transactions/Listeners, FCM Push, OS Notifications, KV, Steps, Widget, Work, Perm, System, Clipboard, Haptics, Device, Audio), `PawPartyNativeBridgeModule.kt`, `PawPartyBridgeHolder.kt`.
- **OS Primitives:** `StepManager.kt` (Health Connect + hardware sensor), `StepSyncWorker.kt` (15-min WorkManager), `PawPartyMessagingService.kt` (FCM), `PawPartyNotificationHelper.kt`, `PawPartyWidgetProvider.kt` + `PawPartyWidgetStore.kt`, `LocalPostcardStore.kt`, `PostcardExporter.kt`, `BgmPlayer.kt`, `OtaBundleManager.kt`, `AppUpdater.kt`.
- **Legacy Native Domain Layer (still in APK for backward compatibility; target for progressive OTA migration):** `StepPartyViewModel.kt` (~2,846 lines), `FirebaseRepository.kt` (~1,968 lines), `PetCareModels.kt`, `GachaModels.kt`, `FoodModels.kt`, `CoopGoalEngine.kt`, `ui/theme/AppStrings.kt`. *(All ~6,100 lines of dead v3 Compose `ui/screens/` and `ui/components/` were removed in `v4.31`.)*

---

## 6. Completed Phases

- **Phase 1 (`v4.17` `#81`):** Offline-first local Health Connect steps & skip redundant `ACTIVITY_RECOGNITION` prompt.
- **Phase 2 & 3 (`v4.18`–`v4.20` / Content `v1.20`–`v1.22`):** Modular tabs, `GlobalHeader`, `AppDialog`, `PetTile`, `<DialogHost>` stack with modal-aware `ToastOverlay`, `NotificationCenter`, explicit native `isOffline`.
- **Phase 4 (`v4.18`–`v4.19`):** Initial `PawPartyNotificationHelper.kt` & background notification channels.
- **Phase 5 (`v4.21`–`v4.31` / Content `v1.24`–`v1.40`):** Interactive `PostcardPhotoCropper`, multi-recipient postcards, 3-pet squad (`👑 Lead ×1.5`), 5-postcard pinning, thread-safe `BgmPlayer`, step-accelerated foraging, full EN/ZH/KO backfill, Group Chat (`💬 Chat`, 500-message cap, `@`/`＠` tagging, implicit reply notifications, unread badge), **3-Layer $0 Push Notifications** (Cloudflare Worker FCM relay + auto-reconnecting listeners + `KEEP` WorkManager + `pawparty_social_v2` heads-up channel + `pendingOpenTarget` deep-link), **Generic Native Platform Bridge (`GenericPlatformBridge.kt` + `platformBridge.ts` + OTA `chatService.ts`)**, removal of ~6,100 lines of dead v3 Compose UI, 10s local-only HC ticker, 1-line marquee banner + rotating tips, and `4×1` animated Home Screen Widget.
- **Phase 6 (Content `v1.41`–`v1.45` + App Shell `v4.32`–`v4.34` `#98`):** Closed all §1, §2, and §6 `design_principle.md` gaps and all 13 adversarial audit findings; expanded `GenericPlatformBridge.kt` (`platformCapabilities` v2) with generic WorkManager control (`workConfigure`/`workGetConfig` + `StepSyncWorker` quiet-hours & enabled KV check), `permGetStatus` (`healthBackgroundSupported`) + `permRequestHealthBackground`, `systemOpenSettings`, `systemShare`, `clipboardSet`, `hapticFeedback`, `deviceGetInfo`, and `audioSetVolume`; wired `StepManager.requestableHealthPermissions()` so Health Connect prompts for optional background read when supported; added the OTA-driven **Background Step Sync** toggle & interval selector (`15m`/`30m`/`1h`/`3h`) in `SettingsTab.tsx`; and added **Offline Pending Chat Outbox** (`services/chatOutbox.ts`, pure OTA `v1.45`) so text & picture messages queue locally while offline with a `⏳ Pending — will send when online` status and auto-flush on reconnect.
- **Phase 7 (App Shell `v4.35` `#99` + Content `v1.46`–`v1.68`):** Added single generic zero-logic `platformCall(op, argsJson)` RPC (`GenericPlatformBridge.kt` v3); added **🌿 Pet Park** (`PetParkPane.tsx`), 5♥ heart rounding fix, multi-tag `@` picker, **0ms Optimistic Action Queue** (`optimisticSync.ts`) with isolated O(1) `PostReactionBar` & `<OutboxRetryManager />`, **Physical Postcard Model** (`postcardService.ts`), fixed **150,000-step Weekly Room Goal** (`coopGoalService.ts`), **Social** tab rename, auto-opening **3-Core-Permission Setup Dialog** (`PermissionSetupDialog.tsx`), 5-page illustrated **HowToPlayDialog**, **Auto-OTA on Open/Resume** (`useUpdateOrchestrator.tsx`), **Pure-OTA Per-Player/Room Banner Overrides** + pure weighted RNG Gacha (`bannerOverrideService.ts`, Star Dust/Pity removed), Pets sub-tab reorder (`Gacha → Pets → Snacks → Park`), and full Hostile Critic self-loop hardening (`v1.65`–`v1.68`).
