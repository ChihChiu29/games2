# PawParty Design Principles (`design_principle.md`)

> **Timeless architectural rules for PawParty (`com.stepparty.app`).**
> This document is written once and changed rarely. **Any edit to [`design.md`](./design.md) or any feature/UI/sync change MUST adhere to these principles.**

---

## 1. Strict Data Channel Isolation
Every piece of app state MUST belong to **exactly one** data channel with a clearly defined source of truth. Never couple unrelated channels inside the same function or error boundary.

| Channel | Authority | Read / Write Rule | Failure Rule |
|---|---|---|---|
| **Local-Only** | Device (`DataStore` / local files) | Never sent to Firebase. | Always works 100% offline. |
| **Client → Firebase (One-Way Push)** | Device | Update local state & UI **first**; push to Firebase asynchronously as best-effort. | Offline/network failure **never** blocks or reverts local UI state; retry on next online sync. |
| **Firebase → Client (One-Way Pull / Listener)** | Server (Firestore) | Client treats server data as read-only; never writes back blindly. | Keep last-known-good state on transient disconnect; never overwrite Client → Firebase local data with stale cache snapshots. |
| **Bidirectional (Synced State)** | Shared (explicit merge contract) | Gate client writes behind `loadedFromServer == true`; use field-level atomic transactions or explicit monotonic/union merge rules. | Server-authoritative grants/overrides always win on conflict; never blind-overwrite whole documents. |

**Corollaries:**
- Reading on-device sensors (Health Connect) MUST NEVER wait for a Firebase round-trip.
- Stale Firestore offline cache snapshots MUST NEVER overwrite fresher on-device data.
- Server-driven catalog content (banners, pets, seasonal foods, OTA manifests) MUST work without APK rebuilds whenever possible.

---

## 2. Single Source of Truth & Zero UI/Logic Duplication
- **One place per control:** Global controls (language toggle, BGM toggle, manual sync, app identity/version pill) live in **shared persistent chrome**, never duplicated across individual tabs.
- **One component per concept:** Shared UI primitives (`AppCard`, `AppButton`, `AppPill`, `PetSprite`, `PostcardView`, `EmptyState`, `SectionHeader`) live in `components/` and are reused everywhere.
- **No monolithic files:** Every tab screen, standalone dialog, notification layer, and domain service lives in its own focused module. `App.tsx` is a thin composition shell only.

---

## 3. Standalone, Context-Free Dialogs with a Real Dialog Stack
- **Consistent visual grammar:** Every dialog in the app MUST use the single `<AppDialog>` template (unified card geometry, backdrop, header with icon + title + close button, `KeyboardAvoidingView` + `ScrollView` body, standardized footer actions, hardware Back support). Raw OS `Alert.alert` is prohibited for app workflows.
- **Context-independent behavior:** A dialog MUST behave and look **100% identically** no matter which tab or entry point opens it. Dialogs are invoked through a global `DialogHost` (`openDialog(type, props)`), never wired to tab-local state.
- **Real Dialog Stack (not stacked native `<Modal>`s):** `DialogHost` manages an ordered stack of dialogs inside a **single** root overlay/modal container so high-joy/urgent popups (e.g., an incoming postcard arriving in the foreground) can cleanly layer on top of any open dialog without Android `<Modal>` backdrop glitches, and dismissing the top dialog smoothly reveals the one underneath.

---

## 4. Unified Notification Bus (In-App + Android OS)
All user feedback and event alerts MUST go through a **single notification library** (`NotificationCenter`) — never scattered ad-hoc banners, timers, or tab-locked popups.

- **Explicit severity tiers:**
  1. **Toast** — ephemeral, non-blocking confirmation (2–3s).
  2. **Global Top Banner** — persistent, dismissible, actionable bar visible on **any tab** (updates, offline status, sync warnings).
  3. **Interrupting Dialog (Dialog Stack)** — reserved for joyful or critical moments that deserve immediate attention regardless of active tab (e.g., incoming postcard delivery, gacha reveal, Sunday weekly recap, room kick notice).
- **Tab independence:** Receiving an event (like a postcard or update) MUST NOT depend on which tab the user happens to be viewing.
- **Cost-conscious Android OS notifications ($0 Spark Tier):** Prefer event-driven push (active Firestore listeners while the process is alive) paired with lightweight periodic local/remote checks (`WorkManager`) and strict local deduplication (`notifiedIds`) so users never get duplicate alerts.

---

## 5. Graceful Offline & Low-Resource Engineering
- **Offline-first UX:** Core personal features (viewing today's steps, daily chart, owned pets, local postcard album) must remain usable without internet.
- **No auto-updates:** Both App Shell (APK) and Content Patch (OTA) updates are **click-to-update only** (banner notification → user taps to download/apply).

---

## 6. Minimize the APK — Generic Native Shell, OTA-Owned Logic
Keep the native Android APK (`VERSION`) as a **thin, stable, feature-agnostic platform shell** that rarely needs updating. Always deliver features, content, and fixes in this strict order of preference:

1. **Server-Driven First (Firestore / GitHub Raw Assets — zero app update):** Banners, pet catalogs, sprites, souvenir postcards, seasonal foods, frame themes, ticket costs, promos, and tuning constants MUST be server-driven so they update live with zero client release.
2. **Content Patch OTA Second (`CONTENT_VERSION` — instant JS bundle, zero APK reinstall):** **All** UI screens, tabs, dialogs, animations, copy, notification-routing rules, social/chat mutations, Firestore schema orchestration, and gameplay/UX logic MUST live in the React Native OTA bundle, built on top of the APK's generic native platform APIs (`platformBridge.ts`).
3. **Native App Shell APK Last Resort (`VERSION` — full APK install):** The native APK exists strictly to provide **generic, reusable OS & SDK primitives** (Firebase Auth, generic Firestore CRUD/Query/Listeners, generic FCM Push Relay + `title`/`body` passthrough, generic OS Notifications, isolated local KV storage, Health Connect / step sensors, Home Screen widget, native media/WebP baking, BGM audio, and OTA updater). **Never** add feature-specific business logic, hardcoded notification rules, or UI-only changes into the APK when (1) or (2) can deliver them.
