# Soulslay — Round 6 Master Quality & Engineering Work Log (Hostile Director Audit vs. `game_design.md`)

> **Workflow Rule:** Address items **one by one**. Every item must pass an **independent QA agent** (`VERDICT: PASS`) before moving to the next item.
> **Triage Note:** Dropped Critic #8 (Bonfire Level-Up `+1` delta preview) — intentionally shows plain-English CURRENT effect per explicit user preference.
> **Status Legend:** `[done@YYYY-MM-DD HH:MM]` · `[ongoing]` · `[not started]`

---

## S0 — Critical / Ship-Blockers

- [done@2026-12-27 15:54] **1. Fix Mid-Enemy-Turn Autosave Corruption & `forceEndTurn` Reload Stranding (`App.tsx`, `game.ts`, `engine.test.ts`)** — Never persist mid-enemy-turn or pending `forceEndTurn` combat states to `localStorage` (persist only stable player-turn / screen-transition snapshots, finish/abort cleanly on `onGoTitle`, and auto-resolve `combat.forceEndTurn` in `deserializeSave`).

---

## S1 — Severe

- [done@2026-12-27 15:56] **2. Display `selfStatus` Buffs (`Thorns` / `Strength`) on Combined Enemy Intent Badges (`CombatScreen.tsx`)** — Render `intent.selfStatus` sigil/amount alongside `damage` and `block` on all 22 combined enemy intents so players are never blindsided by Thorns or Strength buffs.
- [done@2026-12-27 15:58] **3. Emit Floating VFX & Combat Log on Enemy Debuffs, Enemy Self-Buffs, and Player Regen (`combat.ts`, `engine.test.ts`)** — Emit `status_applied` VFX + combat log for enemy-applied debuffs & self-buffs in `resolveSingleEnemyTurn`, and emit `heal` VFX + log when `Regen` heals the player in `beginPlayerTurn`.
- [done@2026-12-27 16:00] **4. Route `ignoreBlock: true` Damage to `totalUnblockableDmg` in `computeLiveCardMetrics` (`combat.ts`, `engine.test.ts`)** — Ensure `nb_spectral_lance` and `rg_radiant_lance` ignore enemy Block when computing `isLethal`.
- [done@2026-12-27 16:02] **5. Delete Zero-Stack `strength`, `dexterity`, and `focus_orb` Entries in `addStatus` (`combat.ts`, `engine.test.ts`)** — When `next === 0`, delete the key from the status map (while still allowing negative values `< 0`) so bogus `0` status pills never linger on unit plates.
- [done@2026-12-27 16:04] **6. Suppress `LETHAL` Badge on Unplayable Cards (`CombatScreen.tsx`)** — Gate `showLethal` on `isCardPlayableInCombat(combat, focusedCardInst, registry)` so 0-energy unplayable AoE/attack cards never flash false `LETHAL` badges.
- [done@2026-12-27 16:06] **7. Pass `liveMetrics` to Floating Dragged Cards & Choice Overlay Cards (`CombatScreen.tsx`)** — Replace `descriptionOverride` with `liveMetrics={computeLiveCardMetrics(...)}` so dragged and choice-modal cards preserve dynamic energy costs and green/red boost/nerf highlighting.

---

## S2 — Medium / Polish

- [done@2026-12-27 16:08] **8. Prevent Stacked `Escape` Handlers from Closing Two Overlays at Once (`App.tsx`, `BonfireScreen.tsx`, `OverlayScreens.tsx`)** — Pass `modalOpen` (or use `stopImmediatePropagation` / top-modal guard) so `Escape` closes only the topmost overlay.
- [done@2026-12-27 16:12] **9. Preview Merged Relic Level & Effect on Duplicate Drops in Reward & Shop (`OverlayScreens.tsx`)** — Show owned-relic merge indicator + `formatRelicDescription(def, nextLevel)` in `RewardScreen` and `ShopScreen` before claiming/buying.
