# PawParty Architecture & Feature Design (`design.md`)

> **MANDATORY PRE-READ:** Before modifying this document or implementing any feature/refactor, **read [`design_principle.md`](./design_principle.md) first**. Every section below must conform to those principles.

This is a living design document for **PawParty / 爪步派對** (`com.stepparty.app`) and should be expanded whenever new features or subsystems are added.

---

## 1. Data Channeling Map

Every state domain in PawParty is strictly classified into one of the four channels defined in `design_principle.md`:

### 1.1 Local-Only (Device Authority)
| Data | Storage | Notes |
|---|---|---|
| Language (`en` / `zh-TW`), BGM toggle | `UserPreferences` (DataStore) | Instant UI apply, persisted locally. |
| Last-seen Weekly Recap week | `pawparty_recap_prefs` | Prevents re-showing Sunday recap. |
| Notified OS alert IDs (`notifiedEventIds`) | `pawparty_notify_prefs` | Deduplicates Android OS notifications. |
| OTA Key-Value Storage (`PlatformBridge.kv`) | `pawparty_ota_kv` | Isolated local prefs owned by OTA JS. |
| Local Postcard Album (`received` / `sent` baked WebP + metadata) | `LocalPostcardStore` | Persisted on phone (up to 1,000 cards). |
| Health Connect raw daily steps cache (`latestLocalStepsByDate`) | In-memory + `UserPreferences` | Instant offline rendering. |

### 1.2 Client → Firebase (One-Way Push, Local-First)
| Data | Local First | Cloud Target | Notes |
|---|---|---|---|
| **My Daily Steps** (`Health Connect` primary, `TYPE_STEP_COUNTER` fallback only if HC unavailable) | Read HC → immediately update Party card, Daily Chart, Walk Streak & Home Widget (`applyLocalStepsToUi`). | `users/{uid}/stepYears/{year}` + `rooms/{roomId}/members/{uid}` | Works 100% offline. Stale Firestore cache snapshots pass through `mergeLocalStepsIntoRoom` and **cannot** overwrite fresher local steps. |
| **My Profile** (name, equipped pet, custom bubbles, showoff postcard IDs) | Save to `UserPreferences` & UI immediately. | `rooms/{roomId}/members/{uid}` | Async push when online. |
| **Outgoing Social Actions** (Moment posts, emoji reactions, 1-line replies, cheers, snack gifts, kick votes) | Optimistic UI feedback via `NotificationCenter`. | `rooms/{roomId}/bulletins`, `users/{targetUid}/socialEvents`, `rooms/{roomId}/kickVotes` | Atomic Firestore writes/transactions. |

### 1.3 Firebase → Client (Server-Driven, Read-Only)
| Data | Source | Delivery | Notes |
|---|---|---|---|
| **OTA & App Shell metadata** | `appConfig/ota` + GitHub Releases | Real-time Firestore listener + 15-min resume check | Click-to-update banner only (never auto-updates). |
| **Monthly Gacha Season** (`skins`, `foods`, `stepsPerDraw`, frame theme) | `gachaSeasons/{yyyy-MM}` | Fetch on launch/sync | Fully server-driven; zero APK rebuild for new banners. |
| **Friends' Room State** (members, weekly podiums, Moments feed, co-op goal, kick vote counts) | `rooms/{roomId}/*` | Real-time Firestore listeners (`observeRoomCurrent`, `observeRoomBulletin`, `observeKickVotes`) | Read-only view of friends; merged with local steps for `self`. |
| **Kick Notice & 7-Day Cooldown** | `rooms/{roomId}/kicks/{uid}` | Real-time listener (`observeMyKickNotice`) | Enforced in `firestore.rules`. |

### 1.4 Bidirectional (Synced State with Conflict Rules)
| Data | Client Mutations | Server Mutations | Conflict Rule |
|---|---|---|---|
| **`gachaState`** (`users/{uid}/gachaState`) | Walking hearts, poking, feeding, foraging, gacha rolls, 5♥ souvenir claims. | Admin compensation pets, bonus tickets, `stepsPerDrawOverride`. | Never write before `loadedFromServer == true`; preserve server-only fields & union unlocked skins / monotonic max lifetime steps. |
| **Transit Postcards** (`users/{uid}/transitPostcards`) | Sender creates transit doc; recipient accepts/rejects & deletes transit doc. | 14-day TTL cleanup (`cleanup_expired_firestore.py`). | Recipient acceptance saves locally first, then deletes Firestore transit payload. |

---

## 2. Tabs & Persistent Shared App Chrome

### 2.1 Global Persistent Top Bar (Rendered Once Above All Tabs)
Eliminates duplicated language buttons, sync buttons, and inconsistent headers across tabs:

```
┌──────────────────────────────────────────────────────────┐
│ 🐾 PawParty  [v4.20 · 1.22]             [中/EN] [🎵] [↻] │
├──────────────────────────────────────────────────────────┤
│ [Global Notification Banner Slot — OTA/Shell/Offline]    │
├──────────────────────────────────────────────────────────┤
│                                                          │
│                  Active Tab Screen Content               │
│                                                          │
├──────────────────────────────────────────────────────────┤
│   🏃 Party   |   🐾 Pets   |   📢 Social  | 📊  |  ⚙️    │
└──────────────────────────────────────────────────────────┘
```

- **Left:** App brand (`🐾 PawParty`) and compact version pill (`v4.20 · 1.22`). *(Room ID is shown prominently on the Party room card and editable/shareable in Settings.)*
- **Right (Persistent across all 5 tabs, min 34dp pills + hitSlop):**
  - **Language Toggle (`EN → 中文 → 한국어 → EN`)** — cyclic 3-language toggle backed by centralized `src/rn/src/i18n.ts`; single implementation in `GlobalHeader`.
  - **BGM Toggle (`🎵/🔇`)** — single implementation backed by thread-safe stop/release `BgmPlayer`.
  - **Sync Button (`↻`)** — triggers offline-first local Health Connect read + Firebase sync, shows `⏳` while syncing.

### 2.2 Clean Tab Responsibilities (5 Tabs)
Each tab lives in its own file under `src/rn/src/tabs/` and owns **only** its screen content:

1. **`PartyTab.tsx` (`🏃 Party`)** — Room card + countdown + Today's Steps (`☀️`) + Health Connect chip, weekly co-op goal, race track with 1–3 walking pets parade (`companionPets`, stacked boost up to `+45%`), medals (`👑🥈🥉`), walk streaks (`🔥 Xd`), today's steps on every player card, up to 5 pinned showoff postcards in a horizontal strip, tapping own pet (`👆 照顧`) → `PetCareDialog`, tapping friend's pet (`👆 互動`) → `FriendVisitDialog` (3-tap Cheer + anonymous vote-to-kick).
2. **`PetsTab.tsx` (`🐾 Pets`)** — 3 subtabs using shared `<PetTile>` (zero duplication, `✓1`/`✓2`/`✓3` squad slot badges): **Pets (`🐾 圖鑑`)** (Exclusive, Unlocked, Starters + Custom Photo), **Gacha (`🎁 扭蛋`)** (monthly banner + `🔥 +5%` featured roster), **Snacks (`🍓 點心`)** (bag + walking speed-up foraging `+1h / 2,000 raw steps`).
3. **`SocialTab.tsx` (`📢 Social`)** — Subtabs: **Moments (`朋友圈`)** (last 50 posts, emoji reactions, 1-line replies, `ConfirmDialog`-guarded deletes, on-the-fly postcard creation reusing `PostcardComposerDialog` in `mode="moment"`) & **Postcards (`明信片`)** (unified timeline, multi-recipient pan & zoom composer, `PostcardViewerDialog`).
4. **`HistoryTab.tsx` (`📊 History`)** — Defaults to **My Daily Steps (`📊 我的每日步數`)** (`DailyStepsChart`, works offline for recent days) + **Weekly Ranks (`🏆 每週排名`)** with pet icons & medals.
5. **`SettingsTab.tsx` (`⚙️ Settings`)** — Quick Guide → Avatar & Health Connect → **Profile & Room** (with one-tap `📤 分享` Room ID) → **Versions & Updates** (outline manual check buttons; coral CTA only when update is available). *(No duplicate Language or BGM toggles.)*

---

## 3. Standalone Dialog System (`AppDialog` + `DialogHost`)

### 3.1 `<AppDialog>` Visual Template (`src/rn/src/components/AppDialog.tsx`)
Every dialog in the app renders through `<AppDialog>`:
- **Card container:** Rounded `24px`, warm cream/white surface (`#FFFDF9`), soft elevation shadow, max width `420px`, max height `86%` of viewport.
- **Header:** Optional emoji/icon badge + bold title + optional subtitle + standardized circular `✕` close button (disabled only when `dismissible={false}`).
- **Body:** Wrapped in `KeyboardAvoidingView` + `ScrollView` (`keyboardShouldPersistTaps="handled"`) so inputs never get covered and small screens never clip.
- **Footer:** Optional sticky action bar with standardized `PrimaryButton` and `SecondaryButton` (consistent height `44px`, radius `14px`, loading spinner state).

### 3.2 `<DialogHost>` Real Dialog Stack (`src/rn/src/dialogs/DialogHost.tsx`)
- Renders **one** root `<Modal transparent animationType="fade">` (when stack is non-empty) containing all active dialogs in stack order:
  - Lower dialogs remain mounted (dimmed underneath) while the top dialog is interactive.
  - Pressing Android hardware Back dismisses the **topmost** dismissible dialog.
- **Global imperative API** (`DialogContext` / `useDialog()`):
  - `openDialog(id, props)` — pushes a dialog onto the stack (deduplicated by `id` if already open).
  - `closeDialog(id?)` — pops the specified or topmost dialog.
  - `replaceDialog(id, props)` — swaps the top dialog.
- **Foreground Postcard Delivery:** When a new postcard arrives while the user is in the foreground on **any tab**, `DialogHost` immediately pushes `PostcardDeliveryDialog` onto the **top of the stack** (even if another dialog is open!). Accepting/rejecting pops it cleanly and returns the user to where they were.

### 3.3 Standalone Dialog Catalog (`src/rn/src/dialogs/`)
| Dialog | Purpose | Entry Points (Identical Everywhere) |
|---|---|---|
| `PetCareDialog` | Inspect pet, animated poke (`+0.01♥`), feed snack, equip, view `+5%` banner & heart boost rules. | Party tab (own pet), Pets Collection, Gacha Reveal ("Inspect"). |
| `FriendVisitDialog` | 3-tap playful patting on friend's pet → sends `+0.1♥` daily Cheer, gift snack, view streak, vote-to-kick. | Party tab (any friend's pet), History tab. |
| `PostcardComposerDialog` | Pick photo → pan/zoom/crop → pick banner frame → pick unused messenger pet → live preview → bake standalone WebP. | Social → Postcards ("Send to Friend"), Social → Moments ("Attach Postcard"). |
| `PostcardDeliveryDialog` | Animated messenger pet delivery + accept / reject (for friend cards) or collect (for 5♥ souvenirs). | Auto-pushed on **any tab** when a postcard arrives. |
| `PostcardViewerDialog` | Full-size postcard inspection, Save to Phone Gallery, Toggle Showoff (up to 3), Delete. | Postcards tab, Party Showoff tap, Moments attachment tap. |
| `GachaResultDialog` | Animated pet pull reveal, rarity halo, duplicate stardust / pity feedback, "Equip Now" button. | Pets → Gacha. |
| `WeeklyRecapDialog` | Celebratory Sunday podium (`👑🥈🥉`) for the newly concluded week. | Auto-pushed once per week on launch/history load. |
| `ForageDropsDialog` | Shows snacks found by 3♥+ pets while away/hourly. | Auto-pushed on **any tab** when foraging drops occur. |
| `SocialInboxDialog` | Summary of received cheers & gifted snacks. | Notification banner tap or auto-pushed on social events. |
| `ConfirmDialog` | Standardized confirmation / info / error alert (replaces raw `Alert.alert`). | Update check results, Delete postcard, Kick vote confirm, Leave room. |

---

## 4. Unified Notification System

### 4.1 In-App `NotificationCenter` (`src/rn/src/notifications/NotificationCenter.tsx`)
Single API used everywhere in RN JS (`notify.toast(...)`, `notify.banner(...)`, `notify.dismissBanner(id)`):

| Tier | Component | Auto-Dismiss | Max Visible | Examples |
|---|---|---|---|---|
- **Tier 1: Toast (`ToastOverlay`)** — Mounted outside `<Modal>` when `stack.length === 0` and inside `DialogHost`'s `<Modal>` when `stack.length > 0`, so toasts are always visible above dialogs on Android.
- **Tier 2: Global Banner (`GlobalBannerSlot`)** — Priority-ordered bar below `GlobalHeader`: OTA update (`100`) > App Shell update (`90`) > Explicit native `isOffline` amber banner (`85`, zero string-sniffing) > Native error (`80`).
| **Tier 3: Immediate Dialog** | Pushed to top of `DialogHost` stack | User action | Stacked | Incoming Postcard delivery (foreground, **any tab**), 5♥ Souvenir, Weekly Recap, Gacha Reveal, Kicked Notice. |

### 4.2 Android OS Notifications ($0 Free Tier — 3-Layer Push + Listener + Periodic Check)
To deliver ~1-second OS notifications at $0/month (Firebase Spark + Cloudflare Workers Free Tier):

1. **Notification Channels (`PawPartyNotificationHelper.kt`):**
   - `pawparty_social_v2` (`IMPORTANCE_HIGH`, `CATEGORY_MESSAGE`, `VISIBILITY_PUBLIC`): New postcard received, `@mentions`, implicit chat replies, shared chat photos, friend cheers (`+0.1♥`), gifted snacks, and generic OTA-driven `title`/`body` pushes.
   - `pawparty_pets` (Default): Pet found a snack while foraging.
   - `pawparty_updates` (Low): New Content Patch or App Shell available.
   - `pawparty_unread` (Low, silent): Unread Group Chat launcher icon badge counter (`setNumber()`).
2. **Three-Layer Event Delivery ($0/month):**
   - **Layer 1 — Instant ~1s FCM Push (`PawPartyMessagingService.kt` + Cloudflare Worker `tools/fcm-relay-worker/`):** Server-driven via `appConfig/push.relayUrl` (RS256 Firebase ID token + room-membership verified). Wakes Android 12–15 even when frozen by Cached Apps Freezer or force-closed; supports generic OTA-supplied `title`/`body` passthrough plus localized templates for legacy senders.
   - **Layer 2 — Real-Time Firestore Listeners:** Auto-reconnecting `addSnapshotListener`s (`transitPostcards`, `socialEvents`) while the process is alive in background.
   - **Layer 3 — Periodic Fallback (`StepSyncWorker`, `WorkManager` `KEEP` every 15 min):** Queries unseen `transitPostcards` + `socialEvents` when offline/missed.
3. **Strict Local Deduplication:**
   - Every notification ID (`postcard:<id>`, `social:<id>`, or OTA `dedupKey`) is recorded in `pawparty_notify_prefs` (`notifiedIds`, capped to last 200 IDs, comma-sanitized) so all 3 layers and foreground dialogs **never** double-notify the user.
4. **Deep-Link Tap Action:**
   - Tapping an Android OS notification launches `MainActivity` with an intent extra (`open_target = "postcard" | "social" | "pets"`), wired via `pendingOpenTarget` to navigate directly to Chat or Postcards on both cold and warm launches.

---

## 5. Target RN Codebase Layout (Decomposing `App.tsx`)

```
stepparty/src/rn/src/
├── App.tsx                       # Thin shell (~150 lines): Providers + GlobalHeader + Banner + ActiveTab + BottomTabs + DialogHost + ToastHost
├── theme.ts                      # Colors, spacing, typography, radii, shared styles
├── i18n.ts                       # Centralized EN / ZH-TW strings (no inline ternary sprawl)
├── types.ts                      # Shared TypeScript interfaces
├── nativeBridge.ts               # Legacy native bridge wrapper + GitHub fallback
├── platformBridge.ts             # Generic stable native platform SDK (Auth, Firestore CRUD/Atomic/Listen, Push, Notify, KV, Steps, Widget)
├── services/
│   └── chatService.ts            # OTA-controlled Group Chat mutations & implicit reply notifications (powered by platformBridge)
├── components/                   # Reusable UI primitives
│   ├── AppDialog.tsx             # Unified dialog shell template
│   ├── GlobalHeader.tsx          # Persistent top bar (brand, version, 中/EN, 🎵/🔇, ↻)
│   ├── PetTile.tsx               # Shared pet tile (Exclusive, Unlocked, Banner, Starters)
│   ├── PetSprite.tsx
│   ├── PostcardView.tsx
│   ├── DailyStepsChart.tsx
│   └── CyclingSpeechBubble.tsx
├── notifications/
│   └── NotificationCenter.tsx    # Unified Toast + Global Banner context & renderer
├── dialogs/
│   ├── DialogHost.tsx            # Single-modal real dialog stack + openDialog/closeDialog API
│   ├── PetCareDialog.tsx
│   ├── FriendVisitDialog.tsx
│   ├── PostcardComposerDialog.tsx
│   ├── PostcardDeliveryDialog.tsx
│   ├── PostcardViewerDialog.tsx
│   ├── GachaResultDialog.tsx
│   ├── WeeklyRecapDialog.tsx
│   ├── ForageDropsDialog.tsx
│   ├── SocialInboxDialog.tsx
│   └── ConfirmDialog.tsx
└── tabs/
    ├── PartyTab.tsx
    ├── PetsTab.tsx
    ├── SocialTab.tsx
    ├── HistoryTab.tsx
    └── SettingsTab.tsx
```

---

## 6. Phased Execution Plan

Each phase is independently testable via visual preview + independent QA and shippable on its own:

- **Phase 1 (Done — `v4.17` `#81`):** Offline-first local Health Connect steps (Client → Firebase decoupling) & skip redundant `ACTIVITY_RECOGNITION` prompt when Health Connect is available.
- **Phase 2 & 3 (Done — `v4.18`–`v4.20` / Content `v1.20`–`v1.22`):** Extracted `theme.ts`, `GlobalHeader`, `AppDialog`, `PetTile`, real `<DialogHost>` stack with modal-aware `ToastOverlay`, `NotificationCenter`, standalone dialogs (`ConfirmDialog`, `PetCareDialog`, `FriendVisitDialog`, `PostcardDialogs`, `EventDialogs`), 5 modular tabs, and explicit native `isOffline` channel state.
- **Phase 4 (Done — `v4.18`–`v4.19`):** Added `PawPartyNotificationHelper.kt` (`POST_NOTIFICATIONS` on Android 13+, 3 notification channels registered on startup, local `notifiedIds` dedup, `open_target` deep-links in `MainActivity.onCreate`/`onNewIntent`) + hybrid Layer A (real-time background Firestore listeners) & Layer B (15-min `StepSyncWorker` fallback).
- **Phase 5 (Done — `v4.21`–`v4.31` / Content `v1.24`–`v1.40`):** Added interactive Pan & Zoom postcard cropper (`PostcardPhotoCropper`), multi-recipient postcards, 3-pet walking squad (`👑 Lead ×1.5` boost via `PetCareEngine.applyLeadMultiplier`), 5-postcard pinning, thread-safe `BgmPlayer`, step-accelerated foraging, full EN/ZH/KO backfill across all pets, snacks, dialogs, banners, notifications, & widget, **Group Chat** (`💬 Chat / 群聊 / 채팅`, 500-message cap, persistent 1-tap bottom composer with reliable auto-scroll, `@`/`＠` tagging + implicit reply-thread notifications + `TYPE_CHAT_PHOTO` room-wide postcard notifications + client-local `lastSeenChatMs` unread counter), **3-Layer $0 Push Notifications** (FCM `PawPartyMessagingService` via server-driven `appConfig/push.relayUrl` + Cloudflare Worker free tier, auto-reconnecting Firestore listeners, and `KEEP`-scheduled `StepSyncWorker`, with `CATEGORY_MESSAGE`/`VISIBILITY_PUBLIC` heads-up channel `pawparty_social_v2` and real `pendingOpenTarget` deep-link navigation to Chat/Postcards), **Generic Native Platform Bridge (`GenericPlatformBridge.kt` + `platformBridge.ts` + OTA `chatService.ts`)** exposing Auth, Firestore CRUD/Query/Listen, FCM push with custom `title`/`body`, OS notifications, isolated KV storage, steps, and widget updates so future logic ships via OTA with zero APK reinstalls (and removed ~6,100 lines of dead v3 Compose UI), 10-second foreground **local-only** Health Connect ticker (`Channel A`) + `READ_HEALTH_DATA_IN_BACKGROUND`, `AppState`-paused `PetSprite` clock, 1-line marquee global banner with rotating bite-size tips, and an ultra-compact `4×1` (`48dp` animated `<ViewFlipper>`) Home Screen Widget with inline unread pill.
