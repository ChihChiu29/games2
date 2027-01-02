# Flick Domination (`WIP_active/flick_domination`)

## 1. Visual Craft, Golden Style & No "Officeware"
- **Tabletop Wargame, Not Dashboard:** No stacked rectangular cards, generic pill badges, flat neon UI, or officeware chrome. Every screen should feel like a physical vintage tabletop board game on a warm walnut table.
- **Minimal On-Screen Text:** Keep text to the absolute minimum—no redundant subtitles, filler captions, or explanatory blurbs under self-explanatory buttons or icons. Let miniatures, icons, and 1–2 word labels speak.
- **Low-Contrast Playfield Framing:** Keep the active felt battlefield airy and low-contrast so plastic war-discs, borders, and kinetic impacts read in `<0.3s`.
- **100% Golden Style ([docs/art/golden_style.jpg](docs/art/golden_style.jpg)):**
  - **Reference Mandate:** Every new screen, unit miniature, terrain prop, map board, and UI chrome element MUST reference `docs/art/golden_style.jpg` (**Vintage Board-Game Miniatures — Classic *Risk* / *Axis & Allies* Molded Plastic**).
  - **Zero Code-Drawn Units or Props:** Never use Canvas2D shapes, `Phaser.Graphics`, SVG, or procedural geometry for soldiers, tanks, artillery, terrain, or tabletop props. Reserve Canvas2D / `Phaser.Graphics` strictly for dynamic runtime VFX/chrome (kinetic impact rings, velocity trails, subtle selection halos, dynamic drop shadows).
  - **Grand Strategy Map:** Illustrated vintage parchment world-map board on a warm walnut tabletop, engraved dashed sea-routes, crisp territory borders, subtle continent washes, and satin-matte molded plastic miniatures casting directional shadows.
  - **Tactical Flick Battlefield:** Clean top-down walnut-and-felt tabletop wargame tray (olive-felt playfield), sculpted molded-plastic terrain (terraced olive ridges, gray stone walls, stone bridges, molded trees), and satin-matte monochromatic plastic units mounted on heavy beveled war-disc bases.
  - **Material, Palette & Lighting:** Satin-matte injection-molded plastic with subtle crevice ambient occlusion (never glossy neon, never flat cartoons, never papercraft). Core faction plastics: **Olive Green**, **Warm Sand Tan**, **Navy Blue**, and **Brick Red**. Warm brass-lamp tabletop lighting.
  - **Sprite Quality Gate:** Generate bespoke PNG sprites on a solid contrasting chroma-key background (e.g. `#9B2B5B` for olive/green units; `#2B5B84` for tan/warm props). Audit alpha solidity on split contrasting backgrounds (never white-only) and verify crisp top-down silhouette, limb count, and facing orientation before wiring.

## 2. One Source of Truth (No Duplication)
- `docs/GAME_DESIGN.md` — live Game Design Document (keep updated whenever rules, terrain/biomes, unit types, or grand-strategy mechanics evolve).
- `FlickInput` (`src/core/flick_input.js`) — ballistic flick gesture detection, velocity windowing, anti-line-drawing guards.
- `BattleScene` / `PhaserBattleHost` (`src/runtime/`) — tactical physics simulation, collisions, friction, and battle lifecycle.
- `TabletopSfx` (`src/core/tabletop_sfx.js`) — synthesized tabletop plastic/wood clack audio.
- `Haptics` (`src/core/haptics.js`) — native Android vibration bridge with web fallback.
- `VERSION` / `package.json` — single app version source (Vite `define` as `__APP_VERSION__`). Use `<major>.<minor>.<patch>` semver.
- **Unified Components & Zero Split-Brain:** Consolidate shared UI chrome, dialogs, and state into one owning module. Delete legacy paths/flags in the same change—never stack band-aid timers or duplicate caches.

## 3. Tactical Flick & Gameplay Rules
- **True Ballistic Flicks Only:** Battle actions are performed by fast physical flicks—never allow slow line-drawing, aim-line cheesing, or lingering drag-and-aim previews. Reject slow/held strokes cleanly with subtle feedback.
- **Simple Game-State Resolution:** Turn transitions and win/lose checks must derive directly from game-world state (all discs settled below stop speed, units eliminated/captured), never arbitrary magic delays.
- **Tactile Payoff:** Every flick launch, wall bounce, and plastic-on-plastic collision must feel physical (weighted momentum transfer, brief impact ring VFX, crisp plastic clack SFX, and haptic tick).

## 4. Platform, Build & Verification
- **Clean Root:** Keep web entry at `src/web/index.html` (never at project root).
- **Layout Editor:** Mount `<LayoutEditorRoot initialLayout={layoutConfig}>` once in `src/web/main.jsx`, backed by `src/config/layout.json` and `viteLayoutSavePlugin`.
- **Android Shell:** Keep `src/android/` generic and feature-agnostic (local asset serving + haptics bridge, `singleTask` + `!isTaskRoot` guard, custom launcher icons across `mdpi`–`xxxhdpi`).
- **Build & Verify:** Bump `VERSION` + `package.json` + `README.md` on every change, run `npm test` and `./build.sh`, and verify `release/flick_domination_v<VERSION>.apk` (`zipalign -c 4` + `apksigner verify --verbose`). Deploy to Moto G via `adb install -r` when connected.
- **Act First on Clear Defects:** Fix obvious visual/UX bugs directly without stalling; only ask when there is a genuine design fork.
