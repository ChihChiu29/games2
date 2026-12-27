# Soulslay — Round 3 Master Quality & Engineering Work Log (Hostile Director Audit)

> **Workflow Rule:** Address items **one by one**. Every item must pass an **independent QA agent** before moving to the next item.
> **Status Legend:** `[done@YYYY-MM-DD HH:MM]` · `[ongoing]` · `[not started]`

---

## S0 — Critical Ship-Blockers

- [done@2026-12-26 19:48] **1. Fix Instant Unavoidable Corrupt Heart Ambush After Doormaker (`mapGen.ts`, `game.ts`)** — Separate `gl_bonfire_summit`, `gl_doormaker_gate`, and `gl_corrupt_heart` safely beyond `BOSS_TRIGGER_RADIUS` (72) on dry walkable land with landmark clearance so defeating Doormaker lets the player walk back to the Bonfire without getting yanked into the 750-HP Corrupt Heart fight.
- [done@2026-12-26 19:52] **2. Make Time Eater's `Time Warp` Actually End the Player's Turn (`combat.ts`, `CombatScreen.tsx`)** — Set `combat.forceEndTurn = true` on the 12th card played against `boss_time_eater` (stopping infinite 0-cost bypasses and routing cleanly through sequential enemy turn choreography) and update the `CombatScreen.tsx` inspect text.
- [done@2026-12-26 19:58] **3. Fix `Burn` Status Piercing Block, Osty & Intangible (`combat.ts`)** — Route `Burn` end-of-turn damage through Block, Osty, and Intangible (clamped to 1 under Intangible, NOT Wrath/Vulnerable-amplified, NOT stripping Plated Armor or triggering Thorns loops).
- [done@2026-12-26 20:03] **4. Fix `Soul Nexus` Dead `Doom` Debuff on Player (`enemies.ts`, `combat.ts`)** — Implement authentic player `Doom` execution (or replace with a working debuff if inappropriate) so `Soul Nexus`'s `Soul Drain` is never a dead no-op status.

---

## S1 — Severe Gameplay, Fidelity, UI & Performance Flaws

- [done@2026-12-26 20:07] **5. Enforce "No Rectangular Menus" Rule Across All 11+ Remaining UI Components (`styles.css`)** — Convert `.relic-plaque-card`, `.waystone-medallion`, `.hearth-mode-sigil`, `.ember-altar-crest`, `.reliquary-header-bar`, `.victory-medallion`, `.toast-banner`, `.title-ota-corner`, `.atlas-mode-pill`, `.dev-debug-hud`, `.vessel-pick-btn`, `.lethal-badge`, and `.status-btn` from plain `border-radius` rectangles into hand-cut / deckled / notched silhouettes.
- [done@2026-12-26 20:09] **6. Fix `Flurry of Blows` Missing Mechanic Description (`watcher.ts`)** — Add explicit `desc` / `upgDesc` explaining that changing Stances returns `Flurry of Blows` from the discard pile to hand.
- [done@2026-12-26 20:12] **7. Fix StS Combat Fidelity Mismatches (`combat.ts`, `classes.ts`, `relics.ts`, `BonfireScreen.tsx`)** — Make `Talk to the Hand` trigger on every Attack hit (even blocked), add `talk_to_the_hand` & `corpse_explosion` to `DEBUFF_STATUSES` (blocked by `Artifact`), document/clarify Defect Turn 2+ Lightning channel (or tie to `cracked_core`), route `ward_talisman` through `gainPlayerBlock`, and make Bonfire Ward text match actual Ward scope (`Poison & Bleed`).
- [done@2026-12-26 20:17] **8. Fix `Echo Form` / `Double Tap` / `Burst` & `Havoc` Hook-Order Bugs (`combat.ts`)** — Fire pre/post card-play hooks per duplicated copy, preserve `cardDamageDelta`/`cardBlockDelta` & `applyPerPlayCardScaling` through `resolveCombatChoice`, and defer `Havoc` post-hooks until a spawned `pendingChoice` resolves.
- [done@2026-12-26 20:23] **9. Allow DEV Mode to Walk Past Spectral Mist Region Gates (`game.ts`, `WorldMapScreen.tsx`)** — Bypass `getBlockingRegionGate` when `gameMode === 'dev'` in both `updatePlayerPositionAction` and `WorldMapScreen`'s RAF loop.
- [done@2026-12-26 20:25] **10. Gate WorldMap Keyboard Shortcuts Behind Open Modals (`WorldMapScreen.tsx`, `App.tsx`)** — Pass `modalOpen` to `WorldMapScreen` and suppress `WASD`/Arrows/`E`/`Space`/`M` while `DeckModal` or `InspectPopover` is open.
- [done@2026-12-26 20:28] **11. Optimize 60 FPS WorldMap Y-Sort & SVG Re-Diffing (`WorldMapScreen.tsx`)** — Pre-sort static structures + `visibleNodes` in `useMemo` and insert the hero cleanly so walking doesn't rebuild/re-sort 350+ objects every frame.
- [done@2026-12-26 20:31] **12. Fix Un-Telegraphed Enemy Self-Buffs & Infinite Soul-Farming Exploit Cards (`enemies.ts`, `necrobinder.ts`, `cards.ts`)** — Add `+3 Thorns` to `phantasmal_gardener`'s label, `+2 Str` to `boss_the_champ`'s label, and add `exhaust: true` to `nb_harvest` & `soul_rend`.

---

## S2 — Medium / Polish, Accessibility, CSS & Hygiene

- [done@2026-12-26 20:34] **13. Fix Web Audio `lfoGain` Node Leak (`audio.ts`)** — Store `lfoGain` in `ambienceNodes` and disconnect it in `stopBonfireAmbience`.
- [done@2026-12-26 20:36] **14. Clear Open Overlays on `onGoTitle` (`App.tsx`)** — Reset `showDeck`, `pileView`, and `inspectEntry` when returning to the Title screen.
- [done@2026-12-26 20:38] **15. Replace Hardcoded `Georgia, serif` in `WorldMapScreen` SVG Labels (`WorldMapScreen.tsx`)** — Switch continental titles and POI labels to `var(--font-display)` (`Cinzel`).
- [done@2026-12-26 20:41] **16. Remove Dead `.panel-scroll`, Legacy `'ashen_vanguard'` Fallback & Unused Glossary Emojis (`styles.css`, `ClassSelectScreen.tsx`, `glossary.ts`)** — Prune `.panel-scroll`, default `ClassSelectScreen` to `'ironclad'`, and strip unused emoji `icon:` properties from `glossary.ts`.
- [done@2026-12-26 20:47] **17. Sync Stale Design Docs & `ART_AUDIT.md` (`docs/gen_effect_order.md`, `docs/gen_ui.md`, `ART_AUDIT.md`)** — Fix Doom timing & `onTakeDamage`/Thorns trigger rule in `gen_effect_order.md`, remove obsolete CSS class/pill refs in `gen_ui.md`, and update live card counts in `ART_AUDIT.md`.
