# Flick Domination (`WIP_active/flick_domination`)

## 1. Concept & Scope
- **Core Loop:** Grand strategy map conquest (Risk-style territories, armies, reinforcements, borders) + turn-based tactical battles where players **flick** army units across a battlefield.
- **Art Style:** TBD — do **not** inherit Twistrio's papercraft style. Define a dedicated art direction before generating final assets.

## 2. Architecture & One Source of Truth
- **Clean Root:** Keep web entry at `src/web/index.html` (never at project root).
- **Version:** Keep `VERSION` and `package.json` in sync (injected as `__APP_VERSION__` via Vite `define`).
- **Layout Editor:** Mount `<LayoutEditorRoot initialLayout={layoutConfig}>` once in `src/web/main.jsx`, backed by `src/config/layout.json` and `viteLayoutSavePlugin`.
- **State Separation:** Keep strategic map state, tactical physics simulation, and UI presentation cleanly separated with a single owning module per concern.

## 3. Build & Verification
- Run `npm test` and `npm run build` for web changes.
- Run `./build.sh` to produce and verify `release/flick_domination_v<VERSION>.apk` (`zipalign -c 4` + `apksigner verify --verbose`).
- Keep `src/android/` generic and feature-agnostic (local asset serving + haptics bridge).
