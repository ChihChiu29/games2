# Soulslay — Round 2 Master Quality & Engineering Work Log (Hostile Director Audit)

> **Workflow Rule:** Address items **one by one**. Every item must pass an **independent QA agent** before moving to the next item.
> **Status Legend:** `[done@YYYY-MM-DD HH:MM]` · `[ongoing]` · `[not started]`

---

## S0 — Critical Ship-Blockers

- [done@2026-12-26 15:34] **1. Implement Enemy `Thorns` in `applyDamageToEnemy` (`combat.ts`)** — Make enemy `thorns` deal retaliatory damage to the player when hit by Attacks (`boss_guardian`, `phantasmal_gardener`, `spiny_toad`, `boss_doormaker`), with VFX, log, and Vitest coverage.
- [done@2026-12-26 15:40] **2. Fix `Artifact` Blocking Negative Stat Debuffs & Couple `Piercing Wail`/`Dark Shackles` (`combat.ts`, `silent.ts`, `colorless.ts`)** — Make `Artifact` block negative `strength`/`dexterity`/`focus_orb` debuffs (`Disarm`, `Malaise`, `Hyperbeam`, `Piercing Wail`, `Dark Shackles`), add `fasting` and `choked` to `DEBUFF_STATUSES`, and couple `gain_strength` restore so Artifact blocking `-Strength` never grants permanent `+Strength`.
- [done@2026-12-26 15:43] **3. Include `Intangible` in `previewEnemyIntentDamage` (`combat.ts`)** — Clamp previewed enemy attack damage to `1` when `playerStatuses.intangible > 0` so intent badges and hero lethal-danger slices never show fake lethal warnings under `Wraith Form` / `Pale Decree`.
- [done@2026-12-26 15:48] **4. Route `Conclude` (`wa_conclude`) Through Sequential Enemy Turn Choreography (`combat.ts`, `App.tsx`)** — Stop calling synchronous `endPlayerTurn` inside `playCardAction`; let `App.tsx` detect `forceEndTurn` and run the full telegraphed sequential enemy turn choreography.
- [done@2026-12-26 15:51] **5. Fix `onEndTurn` 400ms Lethal Hit Pause (`App.tsx`)** — Hold `screen: 'combat'` for 400ms when `beginEnemyTurnAction` or `resolveEnemyStepAction` ends in `'reward'`/`'death'` (matching `onPlayCard` + normalized autosave), so fatal enemy hits / Poison / Doom animations visibly land before transitioning.
- [done@2026-12-26 15:56] **6. Implement Shop Card Purification (`game.ts`, `OverlayScreens.tsx`, `App.tsx`)** — Add `purifyCardAtShop` engine action and wire a Purify ritual stage into `ShopScreen` (honoring `purifyCost` / `purifyUsed` and `hollowing_curse`'s `"Purify at a Bonfire or Shop"` text).

---

## S1 — Severe Gameplay, StS Fidelity, UI & Performance Flaws

- [done@2026-12-26 16:05] **7. Fix Remaining Faked/Mismatched StS 1+2 Cards & Effect Ordering (`cards/*.ts`, `combat.ts`)** — Fix `wa_signature_move` (only Attack in hand), `wa_wallop` (Block = unblocked damage dealt), `wa_spirit_shield` (3/4 Block per card in hand), `ic_sever_soul` (exhaust all non-Attacks), `si_escape_plan` (draw first, Block only if Skill), `si_endless_agony` (duplicate on draw), `si_catalyst+` (3× Poison), `si_bane` (double-hit if Poisoned), `si_bouncing_flask` (3 random bounces), `df_meteor_strike` (cost 5), and fix reversed effect order on `ic_hemokinesis`, `ic_iron_wave`, `si_dash`, `ic_power_through`, `si_leg_sweep`, `wa_prostrate`.
- [done@2026-12-26 16:10] **8. Fix Combat Engine Edge Cases (`combat.ts`, `classes.ts`, `relics.ts`)** — Fix `df_all_for_one` using `getEffectiveCardCost === 0`, return `wa_flurry_of_blows` on Divinity end-of-turn exit, fire card-play hooks/restrictions/per-play scaling in `ic_havoc`, prevent `Regen` wasting a stack on Turn 1 at full HP, and document/clarify Defect Core Surge & Necrobinder base Osty HP in `classes.ts` / `relics.ts`.
- [done@2026-12-26 16:13] **9. Render Boss Mechanic Counters in Combat UI (`CombatScreen.tsx`, `styles.css`)** — Display `Time Eater`'s `X/12` Time Warp clock badge and `Corrupt Heart`'s `X/200` Invincible damage-cap meter right on their enemy plate.
- [done@2026-12-26 16:17] **10. Replace Remaining `glossary.ts` Emojis in Combat & Add 21 Missing `StatusSigilIcon` SVGs (`GameIcons.tsx`, `CombatScreen.tsx`, `combat.ts`)** — Render crisp SVG sigils in `.keyword-callout-chip`, add custom SVGs for all 21 missing `StatusId`s in `StatusSigilIcon`, and remove raw `🛡` from `combat.ts` logs.
- [done@2026-12-26 16:19] **11. Load Real `Cinzel` & `Crimson Pro` Fonts (`index.html`, `styles.css`)** — Load `Cinzel` and `Crimson Pro` (with graceful offline serif fallback) so display/UI typography matches the design system instead of defaulting to `Georgia`.
- [done@2026-12-26 16:24] **12. Optimize WorldMap Fog-of-War, Add Visible Region-Gate Mist Barriers & Fix Biome Ember Tints (`WorldMapScreen.tsx`, `App.tsx`)** — Memoize/optimize `<mask id="worldFogMask">` to avoid 60 FPS re-diffing of 1,200 circles, render visible glowing Spectral Mist gate barriers at locked region passes, and wire real biome IDs for `EmberCanvas` tints.
- [done@2026-12-26 16:30] **13. Fix Event Full-Stockpile Relic Messaging (`game.ts`, `OverlayScreens.tsx`)** — When `state.relics.length >= maxRelicStockpile` (24) during `gain_relic_curse`, accurately report auto-dismantle `+60 Souls` instead of `"Stored in Satchel"`.

---

## S2 — Medium / Polish, Accessibility, CSS & Hygiene

- [done@2026-12-26 16:35] **14. Sync Design Docs (`docs/gen_ui.md`, `docs/gen_effect_order.md`) & Clean Orphaned Legacy Card Art IDs (`artMap.ts`)** — Update `gen_ui.md` and `gen_effect_order.md` to accurately reflect v4.x mechanics (Orbs, Stars, Osty, Divinity, Intangible, Buffer, Choked, Vault, etc.) and prune dead legacy entries from `artMap.ts`.
- [done@2026-12-26 16:46] **15. Prune Remaining Dead CSS Classes & Consolidate Duplicate Selectors (`styles.css`)** — Remove unused CSS classes and merge duplicate top-level selector blocks cleanly without regressions.
- [done@2026-12-26 16:49] **16. Fix Accessibility & Keyboard Focus (`CombatScreen.tsx`, `styles.css`, `index.html`)** — Fix nested `<button>` inside clickable `<div class="combat-choice-card-slot">`, add `:focus-visible` outlines, and remove `user-scalable=no` from `index.html`.
- [done@2026-12-26 16:51] **17. Clean Up Untracked `setTimeout`s in `BonfireScreen.tsx` & `WorldMapScreen.tsx`** — Track and clear all remaining `setTimeout` calls on unmount.
- [done@2026-12-26 16:54] **18. Expand Regression Test Coverage (`engine.test.ts`)** — Ensure full Vitest coverage for every Round 2 S0/S1 fix (enemy Thorns, Artifact vs negative stats, Intangible intent preview, All for One dynamic 0-cost, Flurry Divinity exit, Conclude `forceEndTurn`, Shop purify, Event full-satchel).
