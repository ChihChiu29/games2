# Soulslay — Round 4 Master Quality & Engineering Work Log (Hostile Director Audit)

> **Workflow Rule:** Address items **one by one**. Every item must pass an **independent QA agent** (`VERDICT: PASS`) before moving to the next item. After all Round 4 items pass, run one more **Round 5 critic-then-fix** pass.
> **Status Legend:** `[done@YYYY-MM-DD HH:MM]` · `[ongoing]` · `[not started]`

---

## S0 — Critical Ship-Blockers & User Playtest Directives

- [done@2026-12-27 14:29] **U1. True Zero-Preview Discovery-by-Triggering (`game.ts`, `WorldMapScreen.tsx`, `engine.test.ts`)** — Undiscovered non-boss nodes (enemies, elites, events, chests, shops, unlit bonfires) show **nothing** on the map in NORMAL mode until triggered/entered. Walking into trigger range of an undiscovered enemy, event, chest, or bonfire immediately triggers it (and marks it discovered). Only boss arenas show atmospheric boss fog when approached/revealed.
- [done@2026-12-27 14:36] **U2. Universal Character & Enemy Size Rescaling (`artMap.ts`, `CombatScreen.tsx`, `styles.css`, `engine.test.ts`)** — Audit and universally rescale all 6 playable characters, Osty, and all 48 enemies/bosses using opaque bounding-box fill normalization + lore-accurate visual height tiers (small critters < humanoids/heroes < brutes/elites < towering bosses) on desktop and mobile/480p.
- [done@2026-12-27 14:08] **1. Fix Corrupt Heart `Beat of Death` Routed as Enemy Attack (`combat.ts`)** — Add `isBeatOfDeath?: boolean` to `applyDamageToPlayer` (included in `isNonAttack`, excluded from retaliation) so `Beat of Death` ignores Wrath/Vulnerable scaling, does not strip Plated Armor, and never triggers Bronze Scales/Thorns/Flame Barrier.

---

## S1 — Severe Gameplay, Fidelity, UI & Performance Flaws

- [done@2026-12-27 14:10] **2. Route `Choke` Through `applyDamageToEnemy` to Respect Corrupt Heart 200-HP Cap (`combat.ts`)** — Replace direct `enemy.hp` mutation in `applyCardPlayPreHooks` with `applyDamageToEnemy(..., ignoreBlock = true, ..., isAttack = false)`.
- [done@2026-12-27 14:13] **3. Fix Enemy `Drops:` UI & Remove `starter` Dead Drops (`CombatScreen.tsx`, `WorldMapScreen.tsx`, `enemies.ts`)** — Filter enemy inspect `Drops:` by `isCardInClassPool(state.classId, def)` and replace `df_zap`, `rg_venerate`, and `rg_falling_star` in `enemies.ts` with valid non-starter class cards.
- [done@2026-12-27 14:17] **4. Add Live Previews & `LETHAL` Support for Remaining 5 EffectStep Kinds (`combat.ts`)** — Implement `damage_per_status`, `random_enemy_damage`, `exhaust_hand_damage`, `second_wind`, and `if_stance` (`Halt`) in `computeLiveCardMetrics`.
- [done@2026-12-27 14:24] **5. Convert Remaining Rectangular / `999px` Pills & Fix `clip-path` Clipped Shadows/Borders (`styles.css`)** — Convert `.keyword-callout-chip`, `.boss-mechanic-badge`, `.rune-plaque-cost-seal`, `.illus-star-cost`, and `.atlas-whisper-nav` to hand-cut/sculpted silhouettes, and replace outer `border`/`box-shadow` with `inset` + `filter: drop-shadow` on `.end-turn-btn`, `.map-interact-fab`, `.lore-vellum-slip`, and `.rune-plaque-card.can-channel:hover`.
- [done@2026-12-27 14:36] **6. Add Mobile/480p Responsive Scaling for Osty Companion Standee (`styles.css`)** — Scale `.osty-companion-stage`, `.osty-companion-sprite`, and `.osty-ground-shadow` proportionally under `@media (max-height: 500px), (max-width: 960px)`.
- [done@2026-12-27 14:38] **7. Fix `ClassSelectScreen` Miniature Signature Card Specificity (`styles.css`)** — Add `.class-fan-slot .game-card.illustrated-card` after `.illustrated-card` rules with miniature dimensions and scaled title/desc/cost-gem sizing.
- [done@2026-12-27 14:41] **8. Eliminate `WorldMapScreen` 60 FPS Walk Memoization Churn & Per-Frame Node Scans (`WorldMapScreen.tsx`, `game.ts`)** — Narrow `visibleNodes` deps to `[allNodes, isDev]` and optimize `getBlockingRegionGate` with precomputed node coordinates during 60 FPS walking.

---

## S2 — Medium / Polish, Accessibility, CSS & Hygiene

- [done@2026-12-27 14:43] **9. Pass `locationId` to `getBiomeBg` in `OverlayScreens` (`OverlayScreens.tsx`)** — Pass `state.currentNodeId` so Reward/Death screens keep the exact battle arena variant instead of snapping to variant #1.
- [done@2026-12-27 14:45] **10. Stop `WorldMapScreen` from Hijacking `Tab` Globally (`WorldMapScreen.tsx`)** — Bind overview toggle to `M` only so keyboard `Tab` focus navigation works cleanly.
- [done@2026-12-27 14:47] **11. Prune Dead Legacy CSS Rules (`styles.css`)** — Remove unused `.map-loot-preview`, `.bonfire-medallion-orb`, `.card-art-frame`, `.card-desc`, `.soul-altar-*`, and `.combat-stage-backdrop`.
- [done@2026-12-27 14:49] **12. Sync Minor Doc Drift in `docs/gen_ui.md` (`docs/gen_ui.md`)** — Update `BIOME_STAGE_SPECS` → `BIOME_STAGE_VARIANTS`, remove obsolete CSS class names, and align Bonfire/Relic descriptions with `v4.2.x`.
