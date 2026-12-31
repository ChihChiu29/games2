# Soulslay — Upcoming Work & Roadmap (`todo.md`)

> **Status Legend:** `[ ]` Not started · `[~]` In progress · `[x]` Done
> **Workflow Rule:** Every UI/gameplay/data milestone must pass build + tests + independent QA (`VERDICT: PASS`, 0 issues) before marking `[x]`.

---

## 1. Thorough Renaming (Commercial Launch Prep)
Goal: Replace all distinctive Slay the Spire 1+2 IP names with original Soulslay dark-gothic / paperverse lore before commercial release. Keep generic English words (*Strike*, *Defend*, *Bash*, *Anchor*, *Cleave*, etc.).

- [x] **1.1 Naming Audit & Glossary (`design/renaming_plan.md`)**
  - Audited 721 player-facing entries across `src/data/`, `glossary.ts`, `mapGen.ts`, `CombatScreen.tsx`, and `attributes.ts`; produced cohesive dark-gothic replacement glossary in `design/renaming_plan.md`.
- [x] **1.2 Apply Renames Across Data, UI & Design Docs**
  - Renamed all classes, biomes, enemies/bosses, relics, events, statuses/keywords, cards, engine combat logs/toasts, and updated all 834 unit tests (`0` failures). Preserved Strike-synergy names (`Opening Strike`, `Starfall Strike`, `Tempest Strike`) and all internal IDs/art paths.
- [x] **1.3 Verification**
  - Zero leftover StS/Estus names in player-facing UI/DOM/SVG; `npm run build` clean; `vitest run` **834/834** passed; Independent Playwright QA (`1280×800` & `900×540`) **VERDICT: PASS (0 issues)**.

---

## 2. Paper Cardboard Style for Buttons & UI (*Book of Demons* "Dark Paperverse" Hybrid)
Goal: Replace flat vector/CSS "officeware" controls with tactile physical craft-paper & dark corrugated cardboard UI matching `bg_outskirts.webp` (borrowing *Book of Demons* physical craft principles while staying in Soulslay's dark gothic palette).

- [x] **2.1 Update Art Bible (`design/art_style_cardboard.md`)**
  - Documented "Dark Paperverse" UI craft rules, 4 physical cardboard UI textures, tactile lift/press physics, and combat HUD papercraft rules in `design/art_style_cardboard.md`.
- [x] **2.2 Generate Physical Cardboard UI Textures (`src/public/art/ui/`)**
  - `ui_btn_cardstock_9slice.webp` — Dark charcoal/umber corrugated cardstock button plate with hand-cut edges & brass brad corners.
  - `ui_end_turn_wax_seal.webp` — Heavy embossed crimson wax-seal / die-cut cardstock token for the combat `End Turn` button.
  - `ui_back_bookmark.webp` — Folded dark kraft-paper ribbon / notched bookmark tab for top-left `Back` buttons.
  - `ui_dialog_folio.webp` — Pinned deckled parchment / dark layered folio frame for unified modals, events, rewards, and bonfire overlays.
- [x] **2.3 Refactor Shared UI Components & Combat HUD**
  - Wired all 4 textures (`ui_btn_cardstock_9slice.webp`, `ui_back_bookmark.webp`, `ui_end_turn_wax_seal.webp`, `ui_dialog_folio.webp`) into `DialogPrimitives.tsx`, `CombatHud.tsx`, and `styles.css` with 9-slice framing and tactile lift/push-down physics (`npm run build` + `834/834` vitest passed).
- [x] **2.4 Independent Playwright QA**
  - Verified all screens (`Title`, `Hero Select`, `Deck/Pile Modals`, `Card Inspect`, `Bonfire Hub/Forge`, `Combat Ready/Enemy Turn`) at `1280×800` and `900×540` — **VERDICT: PASS (0 issues, 0 console/page/network errors)**.

---

## 3. Full True Physical Layered Cardboard Art Conversion (Active)
Golden master: `src/public/art/bg_outskirts.webp` · Archive: `img_repo/realistic_v1/` · Progress: `img_repo/cardboard_progress.json`

- [x] **3.0 Vertical Slice (16 assets — Approved)** — 6 Heroes, 2 Enemies, 4 Relics (`dream_catcher` wired into `RELIC_ART_IDS`), 4 Cards.
- [x] **3.1 Wave 1 — Enemies & Bosses (57/57 done — COMPLETE)** — All 57 enemies & bosses converted to True Physical Layered Cardboard (`71` total assets done in `cardboard_progress.json`, `0` failed).
- [x] **3.2 Wave 2 — Relics (131/131 done — COMPLETE)** — All 131 relics converted to True Physical Layered Cardboard (`198` total assets done in `cardboard_progress.json`, `0` failed) and wired into `RELIC_ART_IDS` in `GameIcons.tsx`.
- [~] **3.3 Wave 3 — Cards (213/215 done, 2 remaining)** — +53 cards converted (`card_si_flechettes` through `card_watcher_wrath`, `407` total assets done in `cardboard_progress.json`); paused cleanly on image quota reset (~4h34m) with only `card_watcher_divinity` and `card_wither_hex` left, auto-resume timer scheduled (`task-4333`) to finish Wave 3 and continue into Wave 4 / Task 5.1.
- [ ] **3.4 Wave 4 — Backgrounds & Final Polish**
  - Audit remaining 13 battle backgrounds against `bg_outskirts.webp`.
  - Optional: polish `hero_regent.webp` lower-shin green-screen bounce tint.
  - Contact-sheet visual QA for each wave, update `img_repo/INDEX.md`, run `npm run build` + `vitest run`, bump `VERSION`, and commit/push.

---

## 4. App Launcher Icon (True Physical Layered Cardboard Style)
- [x] **4.1 Design & Generate Cardboard App Icon**
  - Generated true physical layered-cardboard shadowbox app icon (`app_icon.webp`) featuring a coiled bonfire sword pierced into a layered cardstock skull with molten amber paper-cut flames inside a gothic arch.
  - Exported all Android mipmaps (`mipmap-{mdpi,hdpi,xhdpi,xxhdpi,xxxhdpi}/ic_launcher{,_round,_foreground}.png` with dark `#141214` adaptive background) + web `favicon.png`, bumped Shell APK to `v1.2`.

---

## 5. Remaining Cardboard Art & Tabletop Map Overhaul (Needs Image Quota)
- [ ] **5.1 Remaining Non-Card Game Images → Cardboard Style**
  - Audit and convert all remaining non-card/non-relic/non-enemy art (bonfire scene/icon, treasure chest, merchant, event/shrine/altar illustrations, etc.) to True Physical Layered Cardboard matching `bg_outskirts.webp`.
- [ ] **5.2 Cardboard Tabletop World Map Overhaul**
  - Redraw the world map as a physical layered cardboard tabletop board with a cardboard base and upright pop-up cardboard standee decorations (trees, ruins, towers, torches) standing vertically on the board.
  - Replace map node/event icons with matching upright cardboard standee (`立绘`) pieces.
- [x] **5.3 Generate Proper Layered-Cardboard Standee Bases (`standee_base_{hero,minion,elite,boss}.webp`)**
  - Replaced all 4 temporary procedural bases with AI-illustrated physical layered corrugated-cardboard tabletop pedestals (`standee_base_{hero,minion,elite,boss}.webp`), recalibrated `BASE_SLOT_Y_RATIO = 0.362` & `BASE_SOLID_W_RATIO = 0.78` in `standeeFootMetrics.ts`, and verified foot-slot alignment across heroes, minions, elites, and bosses.

---

## 6. Mobile UX, Polish & Moto G Performance (No Image Quota — Ready Now)
- [x] **6.1 Moto G Performance Profiling & Optimization**
  - Eliminated 3 full-world SVG `<feTurbulence>` / `<feDisplacementMap>` fog filters in `WorldMapScreen.tsx` (replaced with GPU-composited `<pattern>` mist), capped `EmberCanvas` to 16 particles @ ~30fps on compact viewports, and disabled `backdrop-filter: blur()` on mobile (`<= 460px`).
- [x] **6.2 Normalize Map Node Icon Sizes**
  - Resized treasure chests (`34×32`) below fight standees (`54×58` minion, `62×66` elite, `78×84` boss) and aligned overview icon hierarchy (`boss > elite > bonfire > minion > shop > event > treasure`).
- [x] **6.3 Two-Tap Card Selection on Touch/Phone**
  - All playable cards on touch now use universal two-tap confirmation (1st tap highlights/raises, 2nd tap plays — including single-enemy attacks, removing drag-only restriction while preserving drag & tap-enemy targeting).
- [x] **6.4 Hero Tabletop Standee Base (`底座`) & Walk/Hop Animation**
  - Added dark-wood & brass-rimmed tabletop standee base (`底座`) with card slot under world-map hero and upgraded `.map-hero-walking` to a crisp board-piece hop-slide animation with synchronized ground-shadow pulse.

---

<details>
<summary>Archive: Completed Round 6 Master Quality & Engineering Work Log (9/9 Done)</summary>

- [done@2026-12-27 15:54] **1. Fix Mid-Enemy-Turn Autosave Corruption & `forceEndTurn` Reload Stranding (`App.tsx`, `game.ts`, `engine.test.ts`)**
- [done@2026-12-27 15:56] **2. Display `selfStatus` Buffs (`Thorns` / `Strength`) on Combined Enemy Intent Badges (`CombatScreen.tsx`)**
- [done@2026-12-27 15:58] **3. Emit Floating VFX & Combat Log on Enemy Debuffs, Enemy Self-Buffs, and Player Regen (`combat.ts`, `engine.test.ts`)**
- [done@2026-12-27 16:00] **4. Route `ignoreBlock: true` Damage to `totalUnblockableDmg` in `computeLiveCardMetrics` (`combat.ts`, `engine.test.ts`)**
- [done@2026-12-27 16:02] **5. Delete Zero-Stack `strength`, `dexterity`, and `focus_orb` Entries in `addStatus` (`combat.ts`, `engine.test.ts`)**
- [done@2026-12-27 16:04] **6. Suppress `LETHAL` Badge on Unplayable Cards (`CombatScreen.tsx`)**
- [done@2026-12-27 16:06] **7. Pass `liveMetrics` to Floating Dragged Cards & Choice Overlay Cards (`CombatScreen.tsx`)**
- [done@2026-12-27 16:08] **8. Prevent Stacked `Escape` Handlers from Closing Two Overlays at Once (`App.tsx`, `BonfireScreen.tsx`, `OverlayScreens.tsx`)**
- [done@2026-12-27 16:12] **9. Preview Merged Relic Level & Effect on Duplicate Drops in Reward & Shop (`OverlayScreens.tsx`)**

</details>
