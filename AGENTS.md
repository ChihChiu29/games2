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
- **Never commit** `.jar`, `.apk`, `.APK`, `.AppImage`, `.idsig`, `.exe`, `.EXE`, `.nds`, `.xci`, `.nsp`, `.nca`, or `eboot*.bin`. Clean temporary test files/logs before committing.

## 6. Architecture & Anti-Band-Aid Rules
- **Fix ownership, never patch symptoms:** Before fixing any bug touching state, sync, networking, or UI lag, grep ALL readers/writers/timers for that concern across the entire codebase first. If a fix requires a magic delay (`setTimeout(1200)`, `settledHold`), a bypass flag (`ignoreIsOfflineFlag`), or a second timer/cache, **STOP** — that is proof the design is split-brain; consolidate into one owner instead.
- **One Source of Truth, One Writer:** Every cross-cutting concern (connectivity/offline, pet hearts, cheers, outbox, etc.) must have **one** owning module and **one** hook/API. When unifying a concern, **delete** every old flag, duplicate cache, and competing timer/loop in the same change — never leave legacy paths beside the new one.
- **Strict Separation — Data vs. Sync vs. Animation/UI:**
  - **Data:** Updates synchronously (0ms) on user action.
  - **Sync:** Coalesces to 1 latest write in the background (never replay N calls; never block UI/close unless a server-computed result is strictly required).
  - **Animation:** Purely visual, bounded, immediately cancellable on idle/close/unmount; never owns or gates data or navigation.
- **State the Ownership Before Editing:** For any non-trivial fix, state in 3 bullets *before* editing code: (a) the single owner, (b) every call site being migrated, and (c) what legacy code/timers are being deleted.
