# Repository Instructions (`games2`)

Universal conventions for all projects and game mods in this repository. Project-specific details (memory offsets, hooks, toolchains, anti-tamper workarounds, config keys, and changelogs) belong in each project's own `README.md` (or `<project>/AGENTS.md`).

## 1. Always Read Before Editing
- Before modifying or overwriting any file, **read the current file on disk** and check `git status` / `git log -n 5`.
- Never overwrite files from memory—changes may have been made and committed in another session.
- **Android APK security pre-check first:** Whenever modding an Android app (`.apk`), **start by checking the source APK for anything malicious or unwanted** (e.g., suspicious permissions, hidden services/receivers, injected loaders/droppers, adware/spyware SDKs, unexpected native `.so` libraries, or anti-tamper/repacker wrappers in `AndroidManifest.xml`, DEX, and assets) and report findings before patching.

## 2. Standard Project Structure
- **Shared mod/port libraries (`portlibs/`):** Place libraries (and their build scripts, headers, and cross-compiled archives) required to make mods and ports work under `portlibs/` at the repository root, so projects can share them without duplicating builds.
- **Game mods (`game_mods/<game>/`):** Place new binary/patch game mods under `game_mods/<game>/` by default.
- **Standalone / non-`game_mods` projects (`<short_game_name>/`):** Place standalone builds/ports/reimplementations in a short game-named directory at the repo root with this layout:
  - `VERSION` — plain-text current version number (e.g., `1.3`).
  - `build.sh` — builds the next version and packages reproducible outputs into `release/`.
  - `src/` — project source code.
  - `release/` — **only** final built/patched artifacts (e.g., portable `.zip` packs with JRE/emulator when available, `*_mod<VERSION>.apk`, `*_mod<VERSION>.nsp` / `*.xci`, `dinput8.dll`, `version.dll`, `eboot.bin`, DOSBox-Pure `.zip` packs) and user-facing `.ini` config files. Keep build and patcher scripts outside `release/`.
  - **Portable / emulator `.zip` bundles:** Whenever we have enough info/template to release a ready-to-run `.zip` bundle with its runtime/emulator (e.g., PC StS portable `.zip` with JRE, Switch Eden `.zip` bundle), that `.zip` bundle is preferred and `release/` must contain **`.zip` ONLY**—omit loose `.jar`, `.xci`/`.nsp`, and `.ini` files from `release/` (keep template `.ini` configs outside `release/` for `build.sh` to pack into the `.zip`).
  - **Nintendo Switch mods:** `release/` must contain **only** the portable emulator `.zip` bundle (e.g., `EdenStS<VERSION>.zip`) when a template is available, or otherwise standalone `.nsp`/`.xci` files—never loose `exefs_patches/` / `atmosphere/` / `.ips` folder trees.
  - `README.md` — per-project usage, changelog, offsets/hooks, and build notes.
  - Additional project-specific directories as needed (e.g., `original_paks/`, `maps/`, `tools/`).
- Keep `game_mods/<game>/` projects self-contained with the same `VERSION`, `build.sh` (and/or patcher script), `release/`, and `README.md` conventions.

## 3. Versioning
- **Bump `VERSION` on every change** (code, patches, or config filename/schema changes).
- Wire `VERSION` into build output names (e.g., `desktop-<VERSION>.jar`, `*_mod<VERSION>.apk`) and in-mod version strings/logs where applicable.
- Add a short entry to the project's `README.md` changelog when bumping `VERSION`.

## 4. Verify Actual Outputs Before Reporting Done
Never report a build as "done" without verifying the actual generated artifact:
- **Java / `.jar` mods:** Confirm `META-INF/MANIFEST.MF`, target Java bytecode version (e.g., Java 8 / major 52 for StS), run `java -Xverify:all`, disassemble patched call sites with `javap` to verify exact method signatures, and execute helper methods in a JVM test.
- **Android `.apk` mods:** Run `zipalign -c 4`, run official `apksigner verify --verbose` (v1/v2/v3), read back the patched bytes/instructions from inside the final `.apk`, and check `AndroidManifest.xml`/DEX for anti-tamper wrappers (e.g., ApkVision `Dex2C`/`libAPKVISION.so`).
- **Nintendo Switch `.nsp` / `.xci` mods:** Read back the final `.nsp`/`.xci`, verify `.cnmt.nca` and all content NCA SHA-256 hashes & sizes, verify ExeFS `section_hashes[0]` / `MasterHash` / block hashes, verify NSO0 section SHA-256 hashes, and disassemble patched ARM64 sites from the extracted `main` NSO.
- **Windows `.dll` / Console `eboot.bin` mods:** Verify exported symbols / ELF headers / patched machine code in the final output.

### Self Testing (Independent Subagent Loop)
- **Author self-checks do not count:** Testing performed by the agent that wrote the code does not satisfy self testing.
- **Always use an independent subagent:** Launch an independent subagent (fresh conversation context) to playtest/verify the actual built artifact (including running it in the real emulator such as `/home/chih/Games/DOSBoxPure` under `xvfb-run` when applicable, inspecting screenshots, exercising controls/edge cases, and auditing for bugs).
- **Fix-and-retest loop:** For every issue the independent subagent finds, fix it, bump `VERSION`, rebuild, and invoke an independent subagent again—repeating in a loop until an independent subagent completes a full pass with **no issues found**.
- **Critic-Then-Todo Workflow ("Let the director speak"):** Follow [instructions/self_loop.md](instructions/self_loop.md) whenever the user says **"Let the director speak"** or requests a full hostile-critic → `todo.md` → one-by-one independent-QA loop.

### Binary-Patching Rigor (No Guessing)
- **Inspect actual game/level data before relaxing any safety guard:** Never remove or weaken a previously added softlock or crash guard based on a guess. Before modifying or relaxing any spawn, trigger, or cutscene filter—or when diagnosing why a hook isn't firing—inspect the actual level/asset data on disk (e.g., `bigfile`, map/stage definitions, script tables) across all stages to prove which exact entities are affected and confirm no scripted sequence is broken.
- **Resolve every unknown symbol/callee first:** Never guess what a PLT import or internal function does from context—resolve PLT imports from `.dynamic`/`.dynsym`/`.rela.plt` and disassemble internal callees to `ret` before branching around or into them.
- **Audit stateful side effects when skipping/redirecting engine code:** Before skipping or short-circuiting any engine function, audit every state mutation it performs (draw-queue counters, double-buffer `EOR #1` toggles, refcounts, locks, pointers) and verify whether callers/siblings outside the skipped block depend on them.
- **Prefer calling the game's own helpers:** Call the binary's existing accessors (e.g. `GetActivePad`) rather than reimplementing struct-field lookups by hand.
- **Run an adversarial static pass *before* handing over the first build:** Diff every modified byte against the original binary, scan the entire `.text` for branches into code caves, check register liveness/null-pointer paths, and symbolically/concretely execute patched ARM64/Thumb helpers extracted from the final output across edge cases.
- **Be explicit about static vs. runtime verification:** When no emulator/hardware is available locally to run the binary, clearly state what was verified statically and what still requires a runtime test—never present static checks as proof of in-game behavior.

## 5. Source Game Files Server
- User-provided source binaries, JARs, and APKs are hosted locally at `http://192.168.1.245:3000/`.
- Download needed files directly into their corresponding project subdirectory.

## 6. Git Hygiene
- **Never commit `.jar`, `.apk`, `.APK`, `.idsig`, `.exe`, `.EXE`, `.nds`, `.xci`, `.nsp`, `.nca`, or `eboot*.bin` files.** Always keep large game binaries and built archives untracked via `.gitignore`.
- Clean up temporary test files/logs (e.g., `info.displayconfig`, `sts_cheat.log`) before committing.
