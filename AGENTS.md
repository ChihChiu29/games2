# Repository Instructions (`games2`)

Universal rules for all projects and mods. Keep project-specific details (offsets, hooks, toolchains, changelogs) in each project's `README.md` or `<project>/AGENTS.md`.

## 1. Before Editing
- Read the current file on disk and check `git status` / `git log -n 5` first; never overwrite from memory.
- **APK security pre-check:** Before modding any `.apk`, inspect `AndroidManifest.xml`, DEX, `.so` libs, and assets for malicious/unwanted code (suspicious permissions, hidden receivers/services, droppers, adware/spyware, anti-tamper wrappers) and report findings first.

## 2. Project Layout
- `portlibs/` — shared libraries, headers, and build scripts used across projects.
- `game_mods/<game>/` — binary/patch mods; `<short_game_name>/` — standalone ports/reimplementations.
- Standard files: `VERSION`, `build.sh`, `src/`, `README.md`, and `release/` (final outputs + user `.ini` only; no scripts).
- **Portable `.zip` bundles:** When a runtime/emulator template exists (e.g., PC JRE, Switch Eden), `release/` must contain **`.zip` only**—no loose `.jar`, `.xci`/`.nsp`, `.ini`, or `exefs_patches/`/`atmosphere/` trees.
- **Eden `.zip` bundles:** When packing a Switch Eden `.zip` file, **never set a game directory** (do not write or leave `Paths\gamedirs` / `Paths\recentFiles` game directory entries in `qt-config.ini`).
- **Android `.apk` builds:** Always include custom launcher icons (`android:icon="@mipmap/ic_launcher"`, `android:roundIcon="@mipmap/ic_launcher_round"`, and compiled `res/mipmap-{mdpi,hdpi,xhdpi,xxhdpi,xxxhdpi}/ic_launcher*.png`).
- **Web/HTML5 & React/Vite dev servers:** Every web/HTML5 or React/Vite game must include `script/start_dev.sh` bound to `0.0.0.0` (LAN-accessible) on a non-standard random port (avoiding common defaults like `8080`/`3000`/`5173`) so projects can run side-by-side and be tested from mobile devices. Must be a "load-all" edit-and-refresh server (or Vite HMR dev server) that reflects code edits immediately on save/refresh without restarting the server (`Cache-Control: no-store` / no-cache headers for static servers), and must print both the normal local/LAN URLs and the layout-editor debug URLs (`/?edit=1`) on startup.
- **React + Vite Visual Layout Editor (`portlibs/react-layout-editor/`):** Mount `<LayoutEditorRoot initialLayout={layoutConfig}>` once at the app root (`main.jsx`) backed by a single `src/config/layout.json` and `viteLayoutSavePlugin({ layout: 'src/config/layout.json' })`—no per-screen `<LayoutProvider>`/`<LayoutItem>` wrappers needed. Keep top-level screen containers and elements cleanly named with semantic classes (or optional `data-layout-id`) so any element on any screen can be clicked, dragged, scaled, rotated, and saved live via `?edit=1` or `Alt+E` (with zero production bundle overhead).

## 3. Versioning
- Bump `VERSION` on every change, wire it into output filenames and in-app version strings, and add a `README.md` changelog entry.

## 4. Verification & Independent QA
Verify the actual generated artifact before reporting done:
- **`.jar`:** `MANIFEST.MF`, target bytecode version, `java -Xverify:all`, `javap` on patched sites, JVM test.
- **`.apk`:** `zipalign -c 4`, `apksigner verify --verbose`, launcher icons (standalone), patched bytes, anti-tamper check.
- **`.nsp`/`.xci`:** `.cnmt.nca`/content/ExeFS/NSO0 SHA-256 hashes & sizes, disassemble patched ARM64 sites.
- **`.dll`/`eboot.bin`:** exports, PE/ELF headers, patched machine code.
- **Independent QA loop:** Author self-checks don't count. Launch a fresh subagent to test the actual built artifact (real emulator under `xvfb-run` when applicable, screenshots, controls, edge cases). Fix every issue, bump `VERSION`, rebuild, and re-verify until a pass finds **0 issues**.
- **"Let the director speak":** Follow [instructions/self_loop.md](instructions/self_loop.md) for the hostile-critic → `todo.md` → independent-QA loop.
- **Game design & UX standards:** Follow [instructions/game_design.md](instructions/game_design.md) when designing, building, or auditing games.
- **Binary patching (no guessing):** Inspect actual level/asset data before relaxing guards; resolve every PLT/internal callee before branching; audit stateful side effects before skipping engine code; prefer calling existing engine helpers; run an adversarial static pass (byte diff, branch/null/liveness checks, concrete helper tests) before handoff; clearly distinguish static vs. runtime checks.

## 5. Source Files & Git Hygiene
- Source binaries/JARs/APKs are hosted locally at `http://192.168.1.245:3000/`—download into the project directory.
- **Local Static Preview Server (`games2` root):** A static HTTP server runs on port `3000` serving the entire `games2/` repository root. To show images, mockups, or static previews to the user, determine the machine's current LAN IP (e.g., `hostname -I` / `ip route`, currently `192.168.1.116`) and send clickable `http://<LAN_IP>:3000/<relative-path-from-games2>` links.
- **Never commit** `.jar`, `.apk`, `.APK`, `.AppImage`, `.idsig`, `.exe`, `.EXE`, `.nds`, `.xci`, `.nsp`, `.nca`, or `eboot*.bin`. Clean temporary test files/logs before committing.

## 6. Architecture, UI & Anti-Band-Aid Principles
- **Fix ownership, never patch symptoms:** Before fixing any bug touching state, sync, networking, or UI lag, grep ALL readers/writers/timers for that concern across the entire codebase first. If a fix requires a magic delay (`setTimeout(1200)`, `settledHold`), a bypass flag (`ignoreIsOfflineFlag`), or a second timer/cache, **STOP** — that is proof the design is split-brain; consolidate into one owner instead.
- **One Source of Truth, One Writer:** Every cross-cutting concern (connectivity/offline, app lifecycle/`AppState`, outbox, domain state, shared UI chrome/primitives) must have **one** owning module and **one** hook/API. When unifying a concern, **delete** every old flag, duplicate cache, and competing timer/loop in the same change — never leave legacy paths beside the new one.
- **Strict Data Channel Isolation:** Assign every piece of state to exactly one channel:
  - *Local-Only:* never sent to server; works 100% offline.
  - *Client → Server Push:* update local state/UI first (0ms), push async best-effort; network failure never blocks or reverts local UI.
  - *Server → Client Pull:* read-only on client; retain last-known-good on disconnect and never overwrite fresher local data with stale cache snapshots.
  - *Bidirectional:* gate writes on server load and use field-level atomic/monotonic merges (never blind-overwrite whole documents).
- **Strict Separation — Data vs. Sync vs. Animation/UI:**
  - **Data:** Updates synchronously (0ms) on user action.
  - **Sync:** Coalesces to 1 latest write in the background (never replay N calls; never block UI/close unless a server-computed result is strictly required).
  - **Animation:** Purely visual, bounded, immediately cancellable on idle/close/unmount; never owns or gates data or navigation.
- **State the Ownership Before Editing:** For any non-trivial fix, state in 3 bullets *before* editing code: (a) the single owner, (b) every call site being migrated, and (c) what legacy code/timers are being deleted.
- **Unified Dialog Stack & Notification Bus:** Render all dialogs through one root `DialogHost` stack and one unified dialog template (context-free across tabs; no stacked OS `<Modal>`s or raw `Alert.alert` for app workflows). Route all alerts through one notification bus with explicit tiers: **Toast** (ephemeral 2–3s) → **Global Top Banner** (persistent/actionable across all tabs) → **Interrupting Dialog** (critical/high-joy moments).
- **Thin Native Shell & Delivery Order (Mobile/Hybrid Apps):** Deliver changes in strict preference order: **1) Server-driven config/assets → 2) OTA JS/content patch → 3) Native APK/binary rebuild last resort**. Keep native shells generic and feature-agnostic; for Android launchers, use `android:launchMode="singleTask"`, restart with `ACTION_MAIN` + `CATEGORY_LAUNCHER`, and guard `!isTaskRoot` in `onCreate()` (short-circuiting `onDestroy()`).
- **Artistic UI Themes ("Signature-Shape First"):** For stylized/artistic themes, never ship plain rectangles with corner stickers—adapt card silhouettes, progress meters, and inner chrome to the theme's signature motif while preserving high-contrast readable interiors.
- **Generated Sprite / Image Quality Gate:** Before shipping generated sprites or game art, audit alpha solidity (no eaten light interiors/edges), inspect on a contrasting colored background (never white-only), and verify anatomy, limb counts, orientation, and frame-to-frame consistency.
