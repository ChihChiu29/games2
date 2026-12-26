# Soulslay — Master Quality & Engineering Work Log

> **Workflow Rule:** Address items **one by one**. Every item must pass an **independent QA agent** before moving to the next item.
> **Status Legend:** `[done@YYYY-MM-DD HH:MM]` · `[ongoing]` · `[not started]`

---

## S0 — Critical Ship-Blockers

- [done@2026-12-26 04:19] **1. Fix v3.7.0 UI Contrast & Layout Bugs** — Fix light-on-light contrast in resolved `.event-folio` (`outcomeText`, `.outcome-stat-tag`, `.relic-card`, `ShrineIcon`), fix `.vessel-pick-btn` horizontal circular medallion alignment & active bottom border, route Player Stance `.status-btn` through `StatusSigilIcon` + `inline-flex` vertical alignment, and fix `.combat-choice-confirm-btn` `clip-path` shadow/border clipping.
- [done@2026-12-26 04:22] **2. Fix 4 Broken Roaming Elite Enemy IDs (`mapGen.ts` + `engine.test.ts`)** — Replace non-existent `'three_sentries'`, `'gremlin_leader'`, `'slavers_taskmaster'`, `'reptomancer'` with valid existing elite IDs (or add them cleanly) and add a Vitest guard verifying 100% of all `node.enemyIds` across the entire map exist in `CONTENT_REGISTRY.enemies`.
- [done@2026-12-26 04:36] **3. Fix `CardView` Disabled Button Swallowing Hover, Keywords & Energy-Shake** — Stop using HTML `<button disabled>` on unplayable cards so hovering `Burn`/`Void`/`Pain`/out-of-energy cards still displays keyword callouts and clicking an out-of-energy card triggers `triggerEnergyShake()` + feedback SFX.
- [done@2026-12-26 04:42] **4. Wire Visible `toast` Banner in `App.tsx`** — Render `gameState.toast` using the styled `.toast-banner` parchment whisper ribbon so all 25+ gameplay/error notifications actually appear to the player.
- [done@2026-12-26 05:21] **5. Enforce Region Gate Locks in Free-Roam & Clean Up Dead Shortcut Banners** — Prevent free-roam walking past undefeated region gate bosses (or block region traversal until gate boss falls) and remove misleading v1.4 "Shortcut Unlocked!" reward banners for non-existent graph edges.

---

## S1 — Severe Performance, Mechanics & Design Fixes

- [done@2026-12-26 05:34] **6. Eliminate 60 FPS Re-Render & 15×/sec Full-State Clone + `localStorage` Jank (`WorldMapScreen.tsx`, `game.ts`, `App.tsx`)** — Debounce/throttle `localStorage` autosave (e.g. on screen/event change or ≥1.5s idle, never 15×/sec while walking), cap/spatial-hash `exploredFog`, and avoid unnecessary full-state JSON clones on micro-movement.
- [done@2026-12-26 06:07] **7. Fix Remaining ~15 Faked StS Cards & Per-Card Combat Scaling (`combat.ts`, `data/cards/`)** — Fix `ic_havoc`, `ic_combust`, `ic_second_wind`, `ic_sentinel`, `ic_berserk`, `si_choke`, `si_fan_of_knives`, `si_shadowmeld`, `df_compile_driver`, `df_chaos`, `df_tesla_coil`, `wa_bowling_bash`, `wa_vault`, `wa_wish`, `wa_judgment`, and add per-instance dynamic combat scaling (`Blood for Blood`, `Rampage`, `Glass Knife`, `Streamline`, `Steam Barrier`, `Sands of Time`, `Eviscerate`).
- [done@2026-12-26 06:21] **8. Fix Multi-Number Card Highlighting & Full Tag Hints (`CardView.tsx`)** — Color BOTH Damage and Block values accurately (context-aware around `damage`/`Block` instead of naive first-integer match), and show all active keywords (`INN`, `ETH`, `RET`, `EXH`) without dropping tags.
- [done@2026-12-26 06:33] **9. Fix 3D Landmark / POI Overlap & Add Landmark Footprint Clearance (`LandmarkStructure3D.tsx`)** — Offset any 3D landmarks that collide with active Boss/Shop/Bonfire POIs (`s3d_ex_tower_sw`, `s3d_ex_tower_se`, `s3d_gl_cathedral`, `s3d_gl_landing`) so standees never clip inside props.
- [done@2026-12-26 06:51] **10. Differentiate Duplicate Relics & Restore Boss Relic Drawbacks (`relics.ts`, `combat.ts`)** — Give `philosophers_stone` (+1 Enemy Strength) and `cursed_key` (Curse on Treasure chest) authentic StS drawbacks, fix `slavers_collar` to grant both Strength and Dexterity (or match description), and differentiate/dedupe overlapping relic pairs.
- [done@2026-12-26 07:04] **11. Fix Async `onEndTurn` Stale Closure & Uncleaned `setTimeout`s (`App.tsx`, `CombatScreen.tsx`)** — Use functional state updates/refs in `onEndTurn` so concurrent state updates aren't overwritten, and track/clear all timers on unmount.

---

## S2 — Polish, UX, Audio & Code Hygiene

- [done@2026-12-26 07:14] **12. Add Combat Keyboard Shortcuts & Clean Remaining Hardcoded Emojis (`CombatScreen.tsx`)** — Add `1–9` card play/select, `E`/`Space` End Turn, `Escape` cancel/close modal; replace remaining floating VFX emojis (`☠`, `🛡`, `♥`, `✨`) with crisp SVG icons.
- [done@2026-12-26 07:21] **13. Persist Mute Setting & Enrich Web Audio SFX (`audio.ts`, `App.tsx`)** — Persist `muted` in `localStorage` and add distinct SFX for Orb channel/evoke, Stance switch, Doom execution, Relic proc, and Bonfire ambience.
- [done@2026-12-26 07:44] **14. Prune Dead CSS, Deduplicate `styles.css` & Sync `ART_AUDIT.md`** — Remove unused legacy CSS classes (`.bonfire-stage-panel`, `.inspect-card`, `.bonfire-drawer`), consolidate duplicate selectors, and regenerate `ART_AUDIT.md` accurately so it reflects 56/56 unique enemies and bespoke Defend art.
- [done@2026-12-26 07:47] **15. Code-Split Vite Bundle (`App.tsx` / `vite.config.ts`)** — Split heavy screens/data chunks so Vite builds cleanly under the 500 KB chunk threshold.
- [done@2026-12-26 07:52] **16. Default Mode Check (`gameMode: 'normal'` for Release)** — Keep `dev` toggleable in HUD, confirm whether default `createNewRun` should start in `'normal'` Fog-of-War mode once testing is complete.
