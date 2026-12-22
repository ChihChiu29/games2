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
│ 🐾 PawParty  [v4.17 · 1.18]  [#ROOM]    [中/EN] [🔊] [↻] │
├──────────────────────────────────────────────────────────┤
│ [Global Notification Banner Slot — OTA / Offline / Info] │
├──────────────────────────────────────────────────────────┤
│                                                          │
│                  Active Tab Screen Content               │
│                                                          │
├──────────────────────────────────────────────────────────┤
│   🏃 Party   |   🐾 Pets   |   💌 Social  | 📊  |  ⚙️    │
└──────────────────────────────────────────────────────────┘
```

- **Left:** App brand (`🐾 PawParty`), compact version pill (`v4.17 · 1.18`), active room pill (`#ROOM`).
- **Right (Persistent across all 5 tabs):**
  - **Language Toggle (`中/EN`)** — single implementation; removed from Party & Settings tabs.
  - **BGM Toggle (`🔊/🔇`)** — single implementation.
  - **Sync Button (`↻`)** — triggers offline-first local Health Connect read + Firebase sync, shows subtle spinner while syncing.

### 2.2 Clean Tab Responsibilities (5 Tabs)
Each tab lives in its own file under `src/rn/src/tabs/` and owns **only** its screen content:

1. **`PartyTab.tsx` (`🏃 Party`)** — Weekly race track, competition medals (`👑🥈🥉`), reset countdown, step source status chip, co-op goal card, daily walk streak badges (`🔥 Xd`), showoff postcards, tapping own pet → `PetCareDialog`, tapping friend's pet → `FriendVisitDialog`.
2. **`PetsTab.tsx` (`🐾 Pets`)** — Subtabs: **Collection** (unlocked/locked pets, `🔥 +5%` featured badge, tap → `PetCareDialog`), **Gacha** (monthly banner showcase, pity counter, pull button → `GachaResultDialog`), **Snacks** (seasonal & base snack inventory, tap to feed or gift).
3. **`SocialTab.tsx` (`💌 Social`)** — Subtabs: **Moments (`朋友圈`)** (last 50 posts, emoji reactions, 1-line replies, compose button → `PostcardComposerDialog` / post composer) & **Postcards** (unified timeline of sent/received/5♥ souvenirs, compose button → `PostcardComposerDialog`, tap card → `PostcardViewerDialog`).
4. **`HistoryTab.tsx` (`📊 History`)** — Interactive `DailyStepsChart` (7D / 30D / 90D / 1Y / 2Y, works offline for recent days) + Past Weeks Room Leaderboard with pet icons & medals.
5. **`SettingsTab.tsx` (`⚙️ Settings`)** — Concise Quick Guide at top, Profile & Room editor (nickname, custom photo avatar, 5 speech bubbles, room switch, Showoff Postcard picker), Health Connect status/permissions, Versions & Updates card (Content Patch vs App Shell). *(No duplicate Language or BGM toggles.)*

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
| **Tier 1: Toast** | Floating pill at bottom-above-tabbar | Yes (`2.5s`) | 1 (latest replaces) | `❤️ +0.01♥`, `Saved to Gallery!`, `Already on latest version`, `Copied room code`. |
| **Tier 2: Global Banner** | Compact bar below Global Top Bar | No (dismissible `✕` or resolved) | 1 highest-priority + expandable count | Content Patch OTA available (tap to update), App Shell APK update available, Offline mode ("Showing local Health Connect steps"), Sync error. |
| **Tier 3: Immediate Dialog** | Pushed to top of `DialogHost` stack | User action | Stacked | Incoming Postcard delivery (foreground, **any tab**), 5♥ Souvenir, Weekly Recap, Gacha Reveal, Kicked Notice. |

### 4.2 Android OS Notifications ($0 Spark Tier — Hybrid Push + Periodic Check)
To deliver timely OS notifications without paying for Cloud Functions / FCM:

1. **Notification Channels (`PawPartyNotificationHelper.kt`):**
   - `pawparty_social` (High/Default): New postcard received, friend cheered your pet (`+0.1♥`), friend gifted you a snack.
   - `pawparty_pets` (Default): Pet found a snack while foraging.
   - `pawparty_updates` (Low): New Content Patch or App Shell available.
2. **Two-Layer Event Trigger (Zero Paid Backend):**
   - **Layer A — Real-Time Push (Instant while process is alive in background):** Existing Firestore `addSnapshotListener`s (`transitPostcards`, `socialEvents`) stay connected while Android keeps the app process cached. When a new doc arrives while `MainActivity` is paused/backgrounded, it writes to local state and immediately fires an Android OS notification!
   - **Layer B — Periodic Fallback (`StepSyncWorker`, `WorkManager` every 15 min):** When Android Doze kills the app process, `StepSyncWorker` wakes up on its 15-minute schedule, queries lightweight unread `transitPostcards` + `socialEvents` (tiny read count, well inside Spark's 50k reads/day limit), and fires OS notifications for any unseen IDs.
3. **Strict Local Deduplication:**
   - Every notification ID (`postcard:<id>`, `social:<id>`) is recorded in `pawparty_notify_prefs` (`notifiedIds`, capped to last 200 IDs) so Layer A, Layer B, and foreground dialogs **never** double-notify the user.
4. **Deep-Link Tap Action:**
   - Tapping an Android OS notification launches `MainActivity` with an intent extra (`open_target = "postcard" | "social" | "pets"`), which opens the matching dialog/tab directly.

---

## 5. Target RN Codebase Layout (Decomposing `App.tsx`)

```
stepparty/src/rn/src/
├── App.tsx                       # Thin shell (~150 lines): Providers + GlobalHeader + Banner + ActiveTab + BottomTabs + DialogHost + ToastHost
├── theme.ts                      # Colors, spacing, typography, radii, shared styles
├── i18n.ts                       # Centralized EN / ZH-TW strings (no inline ternary sprawl)
├── types.ts                      # Shared TypeScript interfaces
├── nativeBridge.ts               # Native bridge wrapper + GitHub fallback
├── components/                   # Reusable UI primitives
│   ├── AppDialog.tsx             # Unified dialog shell template
│   ├── GlobalHeader.tsx          # Persistent top bar (brand, version, room, 中/EN, BGM, Sync)
│   ├── BottomTabBar.tsx          # 5-tab bar with unread badges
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
- **Phase 2 (OTA-only JS Refactor — Core Infrastructure):**
  - Extract `theme.ts`, `components/GlobalHeader.tsx`, `components/AppDialog.tsx`, `dialogs/DialogHost.tsx` (real stack), and `notifications/NotificationCenter.tsx` (Toast + Global Banner).
  - Remove duplicated Language/BGM/Sync controls from individual tabs; route all `Alert.alert`, `pokeToast`, `otaBanner`, and `errorMessage` through `NotificationCenter` / `ConfirmDialog`.
  - Make incoming postcard delivery pop up immediately on **any tab** via `DialogHost`.
- **Phase 3 (OTA-only JS Refactor — Standalone Dialogs & Modular Tabs):**
  - Extract all standalone dialogs into `src/rn/src/dialogs/` and all 5 tabs into `src/rn/src/tabs/` so `App.tsx` shrinks from 133 KB to a ~150-line shell.
- **Phase 4 (Native App Shell — Android OS Social Notifications):**
  - Add `PawPartyNotificationHelper.kt` (`POST_NOTIFICATIONS` on Android 13+, 3 notification channels, local `notifiedIds` dedup, deep-link tap handling).
  - Wire hybrid Layer A (real-time background Firestore listener) + Layer B (15-min `StepSyncWorker` check) for incoming postcards, cheers, and snack gifts.
