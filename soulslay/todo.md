# Soulslay — Round 5 Master Quality & Engineering Work Log (Hostile Director Audit)

> **Workflow Rule:** Address items **one by one**. Every item must pass an **independent QA agent** (`VERDICT: PASS`) before moving to the next item.
> **Status Legend:** `[done@YYYY-MM-DD HH:MM]` · `[ongoing]` · `[not started]`

---

## S0 — Critical Ship-Blockers

- *(None — 0 S0 ship-blockers found in Round 5 audit!)*

---

## S1 — Severe Gameplay, Fidelity, UI & Layout Flaws

- [done@2026-12-27 15:00] **1. Persist Shop Stock & Purify State Per Node (`types.ts`, `game.ts`, `engine.test.ts`)** — Store shop inventories in `shopsByNodeId?: Record<string, ShopState>` on `GameState` (updated in `openShop`, `buyShopItem`, `purifyCardAtShop`, with backward-compatible fallback in `deserializeSave`) so bouncing between shops cannot infinitely reroll stock or bypass the per-shop Purify limit.
- [done@2026-12-27 15:03] **2. Cap Corrupt Heart `LETHAL` at 200 HP/Turn & Add Live Previews for `judgment_execute`, `damage_per_mark`, `next_turn_block` (`combat.ts`, `engine.test.ts`)** — Enforce Corrupt Heart's `200 - combat.heartDamageThisTurn` Invincible cap in `computeLiveCardMetrics`, and add live preview / `LETHAL` support for `Judgment`, `Pressure Points`, and `next_turn_block` cards (`Dodge and Roll`, `Charge Battery`).
- [done@2026-12-27 15:12] **3. Fix Battle Arena Vertical Clipping & 480p Hand-Tray Overlap on Tall Bosses (`styles.css`, `CombatScreen.tsx`)** — Add intermediate `@media (max-height: 640px)` tier (`--stage-scale: 0.82`, `.combat-bottom` `174px`) and replace hardcoded `- 46px` ground plate offset with responsive `var(--ground-plate-offset, 46px)` (`24px` at `max-height: 500px`).

---

## S2 — Medium / Polish, Accessibility & Hygiene

- [done@2026-12-27 15:14] **4. Prevent `WorldMapScreen` Global `Enter`/`Space` from Hijacking Focused Buttons (`WorldMapScreen.tsx`)** — Skip `Enter`/`Space` interact shortcut when `e.target` is inside an interactive element (`button, a, input, select, textarea, [role="button"]`).
- [done@2026-12-27 15:16] **5. Short-Circuit Post-Play Relics When `Beat of Death` Kills the Player (`combat.ts`, `engine.test.ts`)** — Immediately call `checkCombatEnd` and break if `beat_of_death` drops `state.hp <= 0` so post-play relics never fire for a dead player.
- [done@2026-12-27 15:18] **6. Fix Negative Status Floating VFX Formatting (`+-6 Strength` → `-6 Strength`) (`CombatScreen.tsx`)** — Prepend `+` only when `val > 0` in `status_applied` floating VFX text.
- [done@2026-12-27 15:20] **7. Add `Escape` Key Dismissal to Bonfire Forge Confirm & Shop Purify Overlays (`BonfireScreen.tsx`, `OverlayScreens.tsx`)** — Bind `Escape` to dismiss `forgeConfirm` in `BonfireScreen` and `purifyConfirm` → `purifyOpen` in `ShopScreen`.
