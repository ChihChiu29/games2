# The Silent (Shadow) — Complete StS 1 + StS 2 Card Design

> **Completion Status:** ✅ **83 / 83 Cards + Engine Foundations Implemented, Critiqued & Verified (0 `tsc` errors, 831/831 tests passing, clean Vite build)** · ⏳ **Phase 7 Unique Art (`card_si_*.webp`) queued (waiting on image-generation quota reset)**
> **Class:** The Silent (`classId: 'silent'`, card `archetype: 'shadow'`)  
> **Starting HP:** 76 (`baseHp: 58` + `3 Vitality × 6`, per `classes.ts` & `attributes.ts`) · **Starting Relic:** Ring of the Snake (Draw 2 additional cards on Turn 1)  
> **Starter Deck (12):** 5× Strike, 5× Defend, 1× Survivor, 1× Neutralize  
> **Legacy Shadow Cards Policy:** `cards.ts` contains legacy Soulslay-original `shadow` cards (`venom_shiv`, `shadow_step`, `blight_flask`, `dagger_flurry`, `serpent_fangs`, `plague_burst`, `toxic_harvest`, `night_veil`, etc.) for save compatibility. Mark them `excludeFromRewards: true` in `data/cards.ts` AND update `isCardInClassPool()` (`soulslay/src/engine/cards.ts`) to check `!card.excludeFromRewards` so the active Silent reward/shop pool is cleanly the **83 StS 1+2 cards** below.  
> **Potion Omission & StS 2 Fidelity Notes:** Consistent with `design/relics.md`, *Alchemize* (obtain a random Potion) is omitted because Soulslay has no Potions; StS 1 is otherwise 74/74 complete. Intentional StS 2 adaptations: `si_snakebite` (1-cost Attack 5(8) + 4 Poison) and `si_shadowmeld` (1(0)-cost Double current Block) stay as already implemented; `si_fan_of_knives` (Uncommon) and `si_accelerant` (Rare) keep swapped rarities to fill Alchemize's Rare slot; `si_haze` uses the 3-cost Sly AoE Poison design to bolster Silent's Sly archetype.
>
> **Core Archetypes:**
> 1. **Shiv Flurry** — Blade Dance, Cloak and Dagger, Infinite Blades, Storm of Steel, Leading Strike, Accuracy, Fan of Knives, Finisher, After Image, A Thousand Cuts, Envenom
> 2. **Poison & Attrition** — Deadly Poison, Poisoned Stab, Snakebite, Bouncing Flask, Crippling Cloud, Noxious Fumes, Catalyst, Corpse Explosion, Envenom, Bane, Haze, Accelerant
> 3. **Discard & Sly Engine** — Survivor, Acrobatics, Dagger Throw, Prepared, All-Out Attack, Calculated Gamble, Concentrate, Tools of the Trade, Unload, Reflex, Tactician, Sneaky Strike, Eviscerate, Untouchable, Flick-Flack, Haze, Tough Bandages
> 4. **Block, Weak & Intangible** — Neutralize, Sucker Punch, Leg Sweep, Piercing Wail, Malaise, Backflip, Deflect, Dodge and Roll, Blur, Dash, Footwork, After Image, Shadowmeld, Wraith Form
> 5. **Setup, Retain & Burst Turns** — Well-Laid Plans, Setup, Nightmare, Burst, Phantasmal Killer, Bullet Time, Doppelganger, Adrenaline, Predator, Outmaneuver, Grand Finale, Pinpoint

**Status Legend:**
- `[IMPLEMENTED]` — Exists in `soulslay/src/data/cards/silent.ts` and matches spec
- `[FIX]` — Exists in `silent.ts` / `combat.ts` but has a bug or edge-case gap that must be fixed
- `[REWORK]` — Exists in `silent.ts` but needs adjustment to match StS 1+2 spec
- `[NEW]` — Missing from `silent.ts`; ready for sequential worker implementation

---

## 0. Prerequisite Engine Foundations (Must Land Before Silent Card Workers)

1. **Unified Discard Hook, Multi-Discard Snapshots, & `Sly` Queue (`combat.ts`):**
   - Route all hand discards (`choose_discard`, `discard_random`, `discard_hand_draw`, `storm_of_steel`, `discard_non_attacks`, `gambling_chip`) through `onCardDiscarded(state, combat, cardInst, registry, rng, source)` where `source: 'card' | 'relic' | 'scry' | 'end_turn'`.
   - **`Scry` Exclusion (CRITICAL):** `resolveCombatChoice('scry')` discards from `drawPile`, NOT hand — it MUST pass `source: 'scry'`. `Reflex`, `Tactician`, and `Sly` ONLY trigger when `source === 'card' || source === 'relic'` (hand discards during player turn, NEVER `'end_turn'` or `'scry'`).
   - **Multi-Discard Snapshot Rule (CRITICAL):** ALL batch discard loops (`discard_hand_draw`, `storm_of_steel`, `choose_discard` when `hand.length <= count`, and `discard_non_attacks`) MUST snapshot `const toDiscard = combat.hand.splice(0)` (or filtered indices) BEFORE calling `onCardDiscarded()` so `Reflex` drawing cards into `combat.hand` cannot be immediately popped/re-discarded or infinite-loop!
   - **Inside `onCardDiscarded` (`source === 'card' || source === 'relic'`):**
     - Increment `combat.discardedThisTurn += 1` (powers `Sneaky Strike` and `Eviscerate`).
     - Trigger `tough_bandages` relic (+Block).
     - **Reflex (`si_reflex`):** Draw 2 (3) cards (respecting `no_draw` & `MAX_HAND = 10`).
     - **Tactician (`si_tactician`):** Gain 1 (2) Energy.
     - **Sly Keyword (`sly: true` on `CardDef`, StS 2):** Keep `unplayable: false` (Sly cards remain normally playable for Energy). When discarded from hand during player turn, do **NOT** push the Sly card into `discardPile` yet — push it into `combat.slyQueue` instead (prevents duplication/loss if `Reflex` reshuffles `discardPile`). After the discard batch finishes, drain `combat.slyQueue` sequentially: each card executes as a real free card play (`free: true`, triggering `onCardPlayed` hooks like `After Image`, `A Thousand Cuts`, `Choke`, `Finisher`, `Shuriken`, `Letter Opener`, `Burst`, `Beat of Death`, `Time Eater`, `Velvet Choker`; auto-targeting a random living enemy if `single_enemy`) and finishes via `finalizePlayedCard`. If `Velvet Choker` hits 6/6, `Time Eater` sets `forceEndTurn`, or `combat.result !== 'ongoing'`, abort draining and push any remaining unplayed `slyQueue` cards safely into `discardPile`.
2. **Retain Choice at End of Turn (`Well-Laid Plans`) & `App.tsx` / `Vault` Turn Loop (`combat.ts`, `App.tsx`):**
   - Add `StatusId: 'well_laid_plans'` (stacks = max cards to retain) and `CombatChoiceKind: 'retain_from_hand'` (choose `0..N` cards).
   - **No Double-Trigger / No Softlock Split (CRITICAL):** Prompt `retain_from_hand` **BEFORE** running `onTurnEnd` relics/powers (`Orichalcum`, `Pocketwatch`, `Stone Calendar`, `Metallicize`, `Plated Armor`, `Like Water`, `Combust`, Orbs, `Burn`/`Regret`/`Doubt`, Divinity exit) and hand discard — split end-of-turn into `beginEnemyTurnPhase` (checks retain prompt first; if opened, returns immediately without running turn-end effects) and `continueEnemyTurnPhase` (runs turn-end effects + hand discard + enemy setup once retain confirms).
   - **Skip Conditions:** Skip `retain_from_hand` when `well_laid_plans <= 0`, `hand.length === 0`, `runic_pyramid` is equipped, `(combat.playerStatuses.retain_hand ?? 0) > 0` (`Equilibrium`), `combat.forceExtraTurn` (`Vault`), or every card in hand is `ethereal`.
   - **UI & Headless Wiring:** Update `App.tsx` (`runSequentialEnemyTurn`) to check `combat.pendingChoice` after `beginEnemyTurnAction`: if `retain_from_hand` is open, pause enemy steps and resume sequential enemy turns automatically when `resolveCombatChoice('retain_from_hand')` resolves. During hand cleanup, `ethereal` STILL exhausts over `retainThisTurn`; `wa_sands_of_time` triggers its retain discount on `retainThisTurn`; clear `card.retainThisTurn = false` after cleanup.
3. **Unified `getEffectiveCardCost()` Precedence (`Setup`, `Snecko Eye`, `Masterful Stab`, `Pinpoint`, `Eviscerate`, `Bullet Time`):**
   - Add `CardInstance.freeUntilPlayed?: boolean` (distinct from `turnCostOverride`, cleared when that card instance is played).
   - Fix the early return on `card.combatCostOverride !== undefined` (`Snecko Eye`) in `getEffectiveCardCost()` so dynamic cost modifiers still apply. Enforce strict precedence:
     1. `isXCost` / Medkit / Blue Candle → `0`
     2. `Corruption` (`type === 'skill'`) → `0`
     3. `card.turnCostOverride !== undefined` (`Bullet Time`, `Distraction`, `Mummified Hand`) → `Math.max(0, card.turnCostOverride)` (holds at `0` for the turn even if HP is lost later)
     4. `card.freeUntilPlayed` (`Setup`) → `0` (overrides `Snecko Eye` & `Masterful Stab` until played)
     5. Base = `(card.combatCostOverride ?? r.cost) + (card.combatCostDelta ?? 0)`, THEN apply `si_eviscerate` (`-discardedThisTurn`), `costReductionPerSkillThisTurn` (`-skillsPlayedThisTurn`), `costReductionPerExhaust` (`-exhaustedCountThisCombat`), `ic_blood_for_blood` (`-hpLostCountThisCombat`), `costIncreasePerHpLoss` (`+hpLostCountThisCombat`), floored at `0`.
4. **`Nightmare`, `Phantasmal Killer`, `Tools of the Trade`, & `Doppelganger` Engine Support (`types.ts`, `combat.ts`):**
   - `CombatState.nightmareQueue?: Array<{ defId: string; upgrades: number; count: number; ancientEmpowered?: boolean; freeUntilPlayed?: boolean; combatCostOverride?: number; combatDamageDelta?: number }>` — flushed at start of next player turn **BEFORE** normal `drawCards()` (StS 1 `atStartOfTurn` order), routing any `hand.length >= 10` overflow to `discardPile` and firing `onCombatCardCreated`. Auto-pick when `hand.length === 1` (supports `Burst` + `Nightmare`).
   - `StatusId: 'phantasmal'` & `'double_damage'`: at start of player turn, if `phantasmal > 0`, decrement `phantasmal` by 1 and set `double_damage = 1` (boolean flag, so double `Phantasmal Killer` = 2 turns of 2×, NOT 4×). Clear `double_damage` at end of player turn alongside `burst`/`rage`. Apply `if (isAttack && (combat.playerStatuses.double_damage ?? 0) > 0) dmg = Math.floor(dmg * 2);` inside `previewCardDamage()` (passing explicit `isAttack`) so combat damage and `computeLiveCardMetrics()` stay 100% synced.
   - `StatusId: 'tools_of_the_trade'`: runs in `beginPlayerTurn()` **after** `drawCards()` and `triggerRelics('onTurnStart')`; guard against `!combat.pendingChoice` (or queue until `Gambling Chip` resolves on Turn 1) so modals never clobber each other; if `hand.length === 10`, draws 0 and still prompts discard 1.
   - Extend `EffectStep` (`next_turn_draw`, `next_turn_energy`) with `xTimes?: boolean; xBonus?: number` in `types.ts`, `executeEffectStep`, and `computeLiveCardMetrics` (`Chemical X` preview) for `Doppelganger`.
5. **UI, Glossary, Helpers, & Legacy Pool Touchpoints (Required for `tsc` & UX):**
   - `soulslay/src/engine/cards.ts` & `data/cards.ts`: update `isCardInClassPool()` to require `!card.excludeFromRewards`, and mark legacy shadow cards in `data/cards.ts` with `excludeFromRewards: true`.
   - `soulslay/src/data/cards/helpers.ts`: extend `makeCard` `Pick<CardDef, ...>` with `sly`, `costIncreasePerHpLoss`, `costReductionPerSkillThisTurn`, `excludeFromRewards`.
   - `soulslay/src/data/glossary.ts`: add all 8 new `StatusId` entries (`well_laid_plans`, `phantasmal`, `double_damage`, `a_thousand_cuts`, `envenom`, `infinite_blades`, `tools_of_the_trade`, `accelerant`) to `STATUS_GLOSSARY`, plus `Sly` to `KEYWORD_GLOSSARY`, `getCardKeywords()`, and `CardView.getCardTagHints()`.
   - `soulslay/src/ui/CombatScreen.tsx`: add explicit confirm button labels for `retain_from_hand` (`Retain` / `Skip`), `setup_from_hand` (`Place on Top`), and `nightmare_from_hand` (`Nightmare`) so none fall through to `'Forge'`.
   - `soulslay/src/ui/CardView.tsx`: add `liveCost > r.cost` (`num-nerf`) cost gem styling for `Masterful Stab`.
   - `combat.skillsPlayedThisTurn: number` — verify/expose for `Pinpoint`.
6. **Existing Card Audit & Fixes:**
   - **`si_leg_sweep` (`[REWORK]`):** Change from `all_enemies` to `single_enemy` (`Apply 2 (3) Weak. Gain 11 (14) Block.`).
   - **`si_endless_agony` (`[FIX]`):** Use `nextUid(state, 'tmpcard')` instead of ad-hoc `${card.uid}_agony_...`, preserve `freeUntilPlayed` / `ancientEmpowered` on the drawn copy, and verify `MAX_HAND = 10` + non-recursion.
   - **`si_glass_knife` (`[VERIFY]`):** Verify per-instance `-2` damage reduction persists across reshuffles in the same combat and shows accurately in `computeLiveCardMetrics()`.

---

## 1. Starter Cards (4)

| # | `defId` | Card | Type | Cost (Upg) | Origin | Status |
|---|---|---|---|---|---|---|
| 1 | `si_strike` | **Strike** | Attack | 1 (1) | StS 1+2 | `[IMPLEMENTED]` |
| 2 | `si_defend` | **Defend** | Skill | 1 (1) | StS 1+2 | `[IMPLEMENTED]` |
| 3 | `si_survivor` | **Survivor** | Skill | 1 (1) | StS 1+2 | `[IMPLEMENTED]` |
| 4 | `si_neutralize` | **Neutralize** | Attack | 0 (0) | StS 1+2 | `[IMPLEMENTED]` |

1. **Strike** (`si_strike`) — *1 Energy · Attack · Single Enemy* — Base: 6 dmg. Upg: 9 dmg. Counts for `Strike Dummy`.
2. **Defend** (`si_defend`) — *1 Energy · Skill · Self* — Base: 5 Block. Upg: 8 Block.
3. **Survivor** (`si_survivor`) — *1 Energy · Skill · Self* — Base: 8 (11) Block. Discard 1 card.
4. **Neutralize** (`si_neutralize`) — *0 Energy · Attack · Single Enemy* — Base: 3 (4) dmg. Apply 1 (2) Weak.

---

## 2. Common Cards (23 — 19 StS 1 + 4 StS 2)

### 2.1 StS 1 Commons (19 — All Implemented)
5. **Acrobatics** (`si_acrobatics`) `[IMPLEMENTED]` — *1 · Skill · Self* — Draw 3 (4) cards. Discard 1 card.
6. **Backflip** (`si_backflip`) `[IMPLEMENTED]` — *1 · Skill · Self* — Gain 5 (8) Block. Draw 2 cards.
7. **Bane** (`si_bane`) `[IMPLEMENTED]` — *1 · Attack · Single* — 7 (10) dmg; if enemy is Poisoned, deal 7 (10) dmg again.
8. **Blade Dance** (`si_blade_dance`) `[IMPLEMENTED]` — *1 · Skill · Self* — Add 3 (4) Shivs to hand.
9. **Cloak and Dagger** (`si_cloak_and_dagger`) `[IMPLEMENTED]` — *1 · Skill · Self* — Gain 6 Block. Add 1 (2) Shiv(s) to hand.
10. **Dagger Spray** (`si_dagger_spray`) `[IMPLEMENTED]` — *1 · Attack · All* — Deal 4 (6) dmg to ALL enemies twice.
11. **Dagger Throw** (`si_dagger_throw`) `[IMPLEMENTED]` — *1 · Attack · Single* — 9 (12) dmg. Draw 1, Discard 1.
12. **Deadly Poison** (`si_deadly_poison`) `[IMPLEMENTED]` — *1 · Skill · Single* — Apply 5 (7) Poison.
13. **Deflect** (`si_deflect`) `[IMPLEMENTED]` — *0 · Skill · Self* — Gain 4 (7) Block.
14. **Dodge and Roll** (`si_dodge_and_roll`) `[IMPLEMENTED]` — *1 · Skill · Self* — Gain 4 (6) Block now and 4 (6) Block next turn.
15. **Flying Knee** (`si_flying_knee`) `[IMPLEMENTED]` — *1 · Attack · Single* — 8 (11) dmg. Next turn: +1 Energy.
16. **Outmaneuver** (`si_outmaneuver`) `[IMPLEMENTED]` — *1 · Skill · Self* — Next turn: +2 (3) Energy.
17. **Piercing Wail** (`si_piercing_wail`) `[IMPLEMENTED]` — *1 · Skill · All · Exhaust* — ALL enemies lose 6 (8) Strength this turn. Exhaust.
18. **Poisoned Stab** (`si_poisoned_stab`) `[IMPLEMENTED]` — *1 · Attack · Single* — 6 (8) dmg. Apply 3 (4) Poison.
19. **Prepared** (`si_prepared`) `[IMPLEMENTED]` — *0 · Skill · Self* — Draw 1 (2), Discard 1 (2).
20. **Quick Slash** (`si_quick_slash`) `[IMPLEMENTED]` — *1 · Attack · Single* — 8 (12) dmg. Draw 1 card.
21. **Slice** (`si_slice`) `[IMPLEMENTED]` — *0 · Attack · Single* — 6 (9) dmg.
22. **Sneaky Strike** (`si_sneaky_strike`) `[IMPLEMENTED]` — *2 · Attack · Single* — 12 (16) dmg. If you discarded a card this turn, gain 2 Energy.
23. **Sucker Punch** (`si_sucker_punch`) `[IMPLEMENTED]` — *1 · Attack · Single* — 7 (9) dmg. Apply 1 (2) Weak.

### 2.2 StS 2 Commons (4)
24. **Snakebite** (`si_snakebite`) `[IMPLEMENTED]` — *1 Energy · Attack · Single · StS 2* — Deal 5 (8) dmg. Apply 4 Poison.
25. **Leading Strike** (`si_leading_strike`) `[NEW]` — *1 Energy · Attack · Single Enemy · StS 2*  
    - **Base:** Deal 7 damage. Add 1 Shiv to your hand.  
    - **Upgraded (+):** Deal 10 damage. Add 1 Shiv to your hand.  
    - **Worker Spec:** `{ kind: 'damage', amount: 7 }`, `{ kind: 'add_card_to_hand', cardId: 'shiv', count: 1 }`.
26. **Untouchable** (`si_untouchable`) `[NEW]` — *2 Energy · Skill · Self · Sly · StS 2*  
    - **Base:** Sly. Gain 9 Block.  
    - **Upgraded (+):** Sly. Gain 12 Block.  
    - **Worker Spec:** `sly: true`, `{ kind: 'block', amount: 9 }` (12 upgraded). When discarded from hand during player turn, automatically plays for 0 Energy (triggering Block + Dexterity + After Image, NOT re-discarding).
27. **Flick-Flack** (`si_flick_flack`) `[NEW]` — *1 Energy · Attack · All Enemies · Sly · StS 2*  
    - **Base:** Sly. Deal 7 damage to ALL enemies.  
    - **Upgraded (+):** Sly. Deal 9 damage to ALL enemies.  
    - **Worker Spec:** `sly: true`, `target: 'all_enemies'`, `{ kind: 'damage', amount: 7 }` (9 upgraded).

---

## 3. Uncommon Cards (36 — 33 StS 1 + 3 StS 2)

### 3.1 StS 1 Uncommons (33)
28. **Accuracy** (`si_accuracy`) `[IMPLEMENTED]` — *1 · Power · Self* — Shivs deal +4 (+6) damage.
29. **All-Out Attack** (`si_all_out_attack`) `[IMPLEMENTED]` — *1 · Attack · All* — 10 (14) dmg to ALL. Discard 1 random card.
30. **Backstab** (`si_backstab`) `[IMPLEMENTED]` — *0 · Attack · Single · Innate · Exhaust* — Innate. 11 (15) dmg. Exhaust.
31. **Blur** (`si_blur`) `[IMPLEMENTED]` — *1 · Skill · Self* — 5 (8) Block. Block is not removed next turn.
32. **Bouncing Flask** (`si_bouncing_flask`) `[IMPLEMENTED]` — *2 · Skill · All* — Apply 3 Poison to a random enemy 3 (4) times.
33. **Calculated Gamble** (`si_calculated_gamble`) `[IMPLEMENTED]` — *0 · Skill · Self · Exhaust* — Discard hand, draw that many. Upg: removes Exhaust.
34. **Caltrops** (`si_caltrops`) `[IMPLEMENTED]` — *1 · Power · Self* — Gain 3 (5) Thorns.
35. **Catalyst** (`si_catalyst`) `[IMPLEMENTED]` — *1 · Skill · Single · Exhaust* — Double (Triple) an enemy's Poison. Exhaust.
36. **Choke** (`si_choke`) `[IMPLEMENTED]` — *2 · Attack · Single* — 12 dmg. Enemy loses 3 (5) HP per card played this turn.
37. **Concentrate** (`si_concentrate`) `[NEW]` — *0 Energy · Skill · Self · StS 1*  
    - **Base:** Discard 3 cards. Gain 2 Energy.  
    - **Upgraded (+):** Discard 2 cards. Gain 2 Energy.  
    - **Worker Spec:** `{ kind: 'choose_discard', count: 3 }` (2 upgraded), `{ kind: 'gain_energy', amount: 2 }`. Playable even with fewer cards in hand (discards all remaining cards in hand, then grants +2 Energy, matching StS 1).
38. **Crippling Cloud** (`si_crippling_cloud`) `[IMPLEMENTED]` — *2 · Skill · All · Exhaust* — Apply 4 (7) Poison and 2 Weak to ALL. Exhaust.
39. **Dash** (`si_dash`) `[IMPLEMENTED]` — *2 · Attack · Single* — 10 (13) Block, 10 (13) dmg.
40. **Distraction** (`si_distraction`) `[NEW]` — *1 (0) Energy · Skill · Self · Exhaust · StS 1*  
    - **Base:** Add a random Silent Skill into your hand. It costs 0 this turn. Exhaust.  
    - **Upgraded (+):** Cost reduced to 0.  
    - **Worker Spec:** Reuse `{ kind: 'add_random_card_to_hand', cardType: 'skill', archetype: 'shadow', zeroCostThisTurn: true }` (exact `EffectStep` field name is `zeroCostThisTurn`, NOT `costZeroThisTurn`). In `combat.ts`, also exclude `c.id !== 'si_distraction'` (and `excludeFromRewards`) when generating random Skills, respect `MAX_HAND = 10`, and set `turnCostOverride = 0`.
41. **Endless Agony** (`si_endless_agony`) `[IMPLEMENTED]` — *0 · Attack · Single · Exhaust* — When drawn, add a copy to hand. 4 (6) dmg. Exhaust.
42. **Escape Plan** (`si_escape_plan`) `[IMPLEMENTED]` — *0 · Skill · Self* — Draw 1. If Skill, gain 3 (5) Block.
43. **Eviscerate** (`si_eviscerate`) `[IMPLEMENTED]` — *3 · Attack · Single* — Costs 1 less per card discarded this turn. 7 (9) dmg ×3.
44. **Expertise** (`si_expertise`) `[NEW]` — *1 Energy · Skill · Self · StS 1+2*  
    - **Base:** Draw cards until you have 6 in your hand.  
    - **Upgraded (+):** Draw cards until you have 7 in your hand.  
    - **Worker Spec:** Add `{ kind: 'draw_until_hand_size', targetSize: 6 }` (7 upgraded). Computes `needed = Math.max(0, targetSize - combat.hand.length)` AFTER removing `Expertise` from hand, then calls `drawCards(needed)` (respecting `no_draw` and `MAX_HAND = 10`).
45. **Finisher** (`si_finisher`) `[IMPLEMENTED]` — *1 · Attack · Single* — 6 (8) dmg per Attack played this turn.
46. **Flechettes** (`si_flechettes`) `[NEW]` — *1 Energy · Attack · Single Enemy · StS 1+2*  
    - **Base:** Deal 4 damage for each Skill in your hand.  
    - **Upgraded (+):** Deal 6 damage for each Skill in your hand.  
    - **Worker Spec:** Add `{ kind: 'damage_per_skill_in_hand', amount: 4 }` (6 upgraded). Counts Skills currently in `combat.hand` and hits once per Skill (breaking early on `enemy.hp <= 0 || state.hp <= 0` for Thorns/Corpse Explosion; Strength, Vulnerable, Weak, Envenom, and Thorns apply per hit). In `computeLiveCardMetrics()`, set `baseDamage = step.amount`, `liveDamage = perHit`, replace the damage number in `desc`, append `(${perHit}×${skillCount})`, and call `pushProjectedHits(perHit, skillCount)` so `isLethal` works.
47. **Footwork** (`si_footwork`) `[IMPLEMENTED]` — *1 · Power · Self* — Gain 2 (3) Dexterity.
48. **Heel Hook** (`si_heel_hook`) `[NEW]` — *1 Energy · Attack · Single Enemy · StS 1*  
    - **Base:** Deal 5 damage. If the enemy is Weak, gain 1 Energy and draw 1 card.  
    - **Upgraded (+):** Deal 8 damage. If the enemy is Weak, gain 1 Energy and draw 1 card.  
    - **Worker Spec:** Mirror Ironclad's `Dropkick` (`if_target_status: 'weak'` → +1 Energy, draw 1 card). Check Weak before/after damage (still triggers even if enemy dies on hit, matching `Dropkick`).
49. **Infinite Blades** (`si_infinite_blades`) `[NEW]` — *1 Energy · Power · Self · StS 1+2*  
    - **Base:** At the start of your turn, add a Shiv into your hand.  
    - **Upgraded (+):** Innate (`innate: true`). At the start of your turn, add a Shiv into your hand.  
    - **Worker Spec:** Add `StatusId: 'infinite_blades'`. At start of player turn in `beginPlayerTurn()`, add `infinite_blades` Shivs to hand (respecting `MAX_HAND = 10`).
50. **Leg Sweep** (`si_leg_sweep`) `[REWORK]` — *2 Energy · Skill · Single Enemy · StS 1+2*  
    - **Base:** Apply 2 Weak. Gain 11 Block.  
    - **Upgraded (+):** Apply 3 Weak. Gain 14 Block.  
    - **Worker Spec:** Change `target` from `'all_enemies'` to `'single_enemy'` and step target from `'all_enemies'` to `'target'` to match StS 1+2.
51. **Masterful Stab** (`si_masterful_stab`) `[NEW]` — *0 Energy · Attack · Single Enemy · StS 1*  
    - **Base:** Costs 1 additional Energy for each time you lose HP this combat. Deal 12 damage.  
    - **Upgraded (+):** Deal 16 damage.  
    - **Worker Spec:** Add `costIncreasePerHpLoss?: boolean` on `CardDef`. In `getEffectiveCardCost()`, add `combat.hpLossCountThisCombat` (same counter that reduces `Blood for Blood`).
52. **Noxious Fumes** (`si_noxious_fumes`) `[IMPLEMENTED]` — *1 · Power · Self* — Start of turn: apply 2 (3) Poison to ALL enemies.
53. **Predator** (`si_predator`) `[IMPLEMENTED]` — *2 · Attack · Single* — 15 (20) dmg. Next turn: draw 2 additional cards.
54. **Reflex** (`si_reflex`) `[NEW]` — *Unplayable · Skill · Self · StS 1+2*  
    - **Base:** Unplayable. If this card is discarded from your hand, draw 2 cards.  
    - **Upgraded (+):** Unplayable. If this card is discarded from your hand, draw 3 cards.  
    - **Worker Spec:** `cost: 0, target: 'none', unplayable: true` (NEVER `cost: -1`; matches `colorless.ts` unplayable cards). Handled inside unified `onCardDiscarded()` when `source === 'card' || source === 'relic'` (NOT `'end_turn'` or `'scry'`).
55. **Riddle with Holes** (`si_riddle_with_holes`) `[IMPLEMENTED]` — *2 · Attack · Single* — 3 (4) dmg ×5.
56. **Setup** (`si_setup`) `[NEW]` — *1 (0) Energy · Skill · Self · StS 1*  
    - **Base:** Place a card in your hand on top of your draw pile. It costs 0 until it is played.  
    - **Upgraded (+):** Cost reduced to 0.  
    - **Worker Spec:** Add `{ kind: 'choose_setup_to_draw_top', count: 1 }` and `CombatChoiceKind: 'setup_from_hand'`. Moves chosen card from `hand` to top of `drawPile` and sets `card.freeUntilPlayed = true`. Safe no-op if hand is empty.
57. **Skewer** (`si_skewer`) `[IMPLEMENTED]` — *X · Attack · Single* — 7 (10) dmg X times.
58. **Tactician** (`si_tactician`) `[NEW]` — *Unplayable · Skill · Self · StS 1+2*  
    - **Base:** Unplayable. If this card is discarded from your hand, gain 1 Energy.  
    - **Upgraded (+):** Unplayable. If this card is discarded from your hand, gain 2 Energy.  
    - **Worker Spec:** `cost: 0, target: 'none', unplayable: true` (NEVER `cost: -1`). Handled inside unified `onCardDiscarded()` when `source === 'card' || source === 'relic'` (NOT `'end_turn'` or `'scry'`).
59. **Terror** (`si_terror`) `[IMPLEMENTED]` — *1 (0) · Skill · Single · Exhaust* — Apply 99 Vulnerable. Exhaust.
60. **Well-Laid Plans** (`si_well_laid_plans`) `[NEW]` — *1 Energy · Power · Self · StS 1+2*  
    - **Base:** At the end of your turn, Retain up to 1 card.  
    - **Upgraded (+):** At the end of your turn, Retain up to 2 cards.  
    - **Worker Spec:** Add `StatusId: 'well_laid_plans'`. At end of player turn (before hand discard, skipped if `hand.length === 0` or `runic_pyramid` equipped), prompt `retain_from_hand` for up to `well_laid_plans` cards (min 0, max N), mark chosen cards `retainThisTurn = true`, then finish enemy turn phase after choice resolves.

### 3.2 StS 2 Uncommons (3)
61. **Fan of Knives** (`si_fan_of_knives`) `[IMPLEMENTED]` — *2 (1) · Power · Self · StS 2* — Shivs hit ALL enemies. Add 4 Shivs to hand.
62. **Pinpoint** (`si_pinpoint`) `[NEW]` — *3 Energy · Attack · Single Enemy · StS 2*  
    - **Base:** Costs 1 less Energy for each Skill played this turn. Deal 17 damage.  
    - **Upgraded (+):** Deal 22 damage.  
    - **Worker Spec:** Add `costReductionPerSkillThisTurn?: boolean` on `CardDef`. In `getEffectiveCardCost()`, subtract `combat.skillsPlayedThisTurn` (floored at 0).
63. **Haze** (`si_haze`) `[NEW]` — *3 Energy · Skill · All Enemies · Sly · StS 2*  
    - **Base:** Sly. Apply 4 Poison to ALL enemies.  
    - **Upgraded (+):** Sly. Apply 6 Poison to ALL enemies.  
    - **Worker Spec:** `sly: true`, `target: 'all_enemies'`, `{ kind: 'apply_status', status: 'poison', amount: 4, target: 'all_enemies', scaleArcana: true }` (6 upgraded).

---

## 4. Rare Cards (20 — 18 StS 1 + 2 StS 2)

### 4.1 StS 1 Rares (18)
64. **A Thousand Cuts** (`si_a_thousand_cuts`) `[NEW]` — *2 Energy · Power · Self · StS 1*  
    - **Base:** Whenever you play a card, deal 1 damage to ALL enemies.  
    - **Upgraded (+):** Whenever you play a card, deal 2 damage to ALL enemies.  
    - **Worker Spec:** Add `StatusId: 'a_thousand_cuts'`. Place in **`applyCardPlayPreHooks()`** right after `after_image` (NOT `applyCardPlayPostHooks()`, which would cause `A Thousand Cuts` to trigger on itself!). Deal `a_thousand_cuts` non-attack damage (`isAttack = false`) to ALL living enemies and return `false` if `checkCombatEnd()` ends combat.
65. **Adrenaline** (`si_adrenaline`) `[IMPLEMENTED]` — *0 · Skill · Self · Exhaust* — +1 (2) Energy, Draw 2. Exhaust.
66. **After Image** (`si_after_image`) `[IMPLEMENTED]` — *1 · Power · Self* — (Upg: Innate.) Gain 1 Block whenever you play a card.
67. **Bullet Time** (`si_bullet_time`) `[NEW]` — *3 (2) Energy · Skill · Self · StS 1+2*  
    - **Base:** You cannot draw additional cards this turn. Reduce the cost of all cards in your hand to 0 this turn.  
    - **Upgraded (+):** Cost reduced to 2.  
    - **Worker Spec:** Apply `no_draw: 1` to player AND set `c.turnCostOverride = 0` on every card in `combat.hand` where `!resolved.isXCost && !resolved.unplayable` (do NOT filter with `isCardPlayableInCombat()`, so `Grand Finale` and expensive cards still become 0).
68. **Burst** (`si_burst`) `[IMPLEMENTED]` — *1 · Skill · Self* — Next 1 (2) Skill(s) this turn are played twice.
69. **Corpse Explosion** (`si_corpse_explosion`) `[IMPLEMENTED]` — *2 · Skill · Single* — Apply 6 (9) Poison; on death, deal enemy's Max HP to ALL enemies.
70. **Die Die Die** (`si_die_die_die`) `[IMPLEMENTED]` — *1 · Attack · All · Exhaust* — 13 (17) dmg to ALL. Exhaust.
71. **Doppelganger** (`si_doppelganger`) `[NEW]` — *X Energy · Skill · Self · Exhaust · StS 1*  
    - **Base:** Next turn, draw X cards and gain X Energy. Exhaust.  
    - **Upgraded (+):** Next turn, draw X+1 cards and gain X+1 Energy. Exhaust.  
    - **Worker Spec:** `isXCost: true`, `exhaust: true`. Extend `next_turn_draw` and `next_turn_energy` in `EffectStep` (`types.ts`) and `executeEffectStep` (`combat.ts`) with `xTimes?: boolean; xBonus?: number`, and wire `Chemical X` `(X=...)` preview in `computeLiveCardMetrics()`. Steps: `{ kind: 'next_turn_draw', amount: 1, xTimes: true }`, `{ kind: 'next_turn_energy', amount: 1, xTimes: true }` (with `xBonus: 1` on upgrade).
72. **Envenom** (`si_envenom`) `[NEW]` — *2 (1) Energy · Power · Self · StS 1+2*  
    - **Base:** Whenever an Attack deals unblocked damage, apply 1 Poison.  
    - **Upgraded (+):** Cost reduced to 1.  
    - **Worker Spec:** Add `StatusId: 'envenom'`. In `applyDamageToEnemy()` when `isAttack && hpLost > 0 && enemy.hp > 0 && (combat.playerStatuses.envenom ?? 0) > 0`, apply `envenom` Poison to that enemy (respects Artifact!).
73. **Glass Knife** (`si_glass_knife`) `[IMPLEMENTED]` — *1 · Attack · Single* — 8 (12) dmg twice; decreases by 2 each play this combat.
74. **Grand Finale** (`si_grand_finale`) `[IMPLEMENTED]` — *0 · Attack · All* — Only playable if draw pile is empty. 50 (60) dmg to ALL.
75. **Malaise** (`si_malaise`) `[IMPLEMENTED]` — *X · Skill · Single · Exhaust* — Enemy loses X (X+1) Strength and gains X (X+1) Weak. Exhaust.
76. **Nightmare** (`si_nightmare`) `[NEW]` — *3 (2) Energy · Skill · Self · Exhaust · StS 1+2*  
    - **Base:** Choose a card in your hand. Next turn, add 3 copies of that card into your hand. Exhaust.  
    - **Upgraded (+):** Cost reduced to 2.  
    - **Worker Spec:** Add `{ kind: 'choose_nightmare', count: 3 }` and `CombatChoiceKind: 'nightmare_from_hand'`. Auto-pick if `hand.length === 1` (for `Burst` + `Nightmare`); safe no-op if hand is empty. Snapshot `{ defId, upgrades, count: 3, ancientEmpowered, freeUntilPlayed, combatCostOverride, combatDamageDelta }` into `combat.nightmareQueue`. At start of next player turn **before** normal `drawCards()`, spawn 3 fresh instances into hand (overflow `hand.length >= 10` goes to `discardPile`, firing `onCombatCardCreated`).
77. **Phantasmal Killer** (`si_phantasmal_killer`) `[NEW]` — *1 (0) Energy · Skill · Self · StS 1*  
    - **Base:** On your next turn, your Attacks deal double damage.  
    - **Upgraded (+):** Cost reduced to 0.  
    - **Worker Spec:** Apply `phantasmal: 1` status to player. At start of next player turn, decrement `phantasmal` by 1 and set `double_damage = 1` (boolean flag, cleared at end of player turn alongside `burst`/`rage`). Hook `if (isAttack && (combat.playerStatuses.double_damage ?? 0) > 0) dmg = Math.floor(dmg * 2);` inside `previewCardDamage()` (passing explicit `isAttack`) so execution and `computeLiveCardMetrics()` stay synced.
78. **Storm of Steel** (`si_storm_of_steel`) `[IMPLEMENTED]` — *1 · Skill · Self* — Discard hand; add 1 Shiv (Shiv+) per card discarded.
79. **Tools of the Trade** (`si_tools_of_the_trade`) `[NEW]` — *1 (0) Energy · Power · Self · StS 1+2*  
    - **Base:** At the start of your turn, draw 1 card and discard 1 card.  
    - **Upgraded (+):** Cost reduced to 0.  
    - **Worker Spec:** Add `StatusId: 'tools_of_the_trade'`. Runs in `beginPlayerTurn()` **after** `drawCards()` and `triggerRelics('onTurnStart')`, guarded against `!combat.pendingChoice` (or queued after `Gambling Chip` resolves on Turn 1). Draws `tools_of_the_trade` cards (0 if hand is already 10) and prompts `choose_discard` for `tools_of_the_trade` cards (triggering `onCardDiscarded`).
80. **Unload** (`si_unload`) `[NEW]` — *1 Energy · Attack · Single Enemy · StS 1*  
    - **Base:** Deal 14 damage. Discard all non-Attack cards in your hand.  
    - **Upgraded (+):** Deal 18 damage. Discard all non-Attack cards in your hand.  
    - **Worker Spec:** `{ kind: 'damage', amount: 14 }` (18 upgraded), `{ kind: 'discard_non_attacks' }`. Snapshots all non-Attack cards in `combat.hand`, moves them to `discardPile`, and calls `onCardDiscarded()` on each (triggering `Reflex`, `Tactician`, `Sly`, `Tough Bandages`!).
81. **Wraith Form** (`si_wraith_form`) `[IMPLEMENTED]` — *3 · Power · Self* — Gain 2 (3) Intangible. Start of turn: lose 1 Dexterity.

### 4.2 StS 2 Rares (2)
82. **Shadowmeld** (`si_shadowmeld`) `[IMPLEMENTED]` — *1 (0) · Skill · Self · StS 2* — Double your current Block.
83. **Accelerant** (`si_accelerant`) `[NEW]` — *1 Energy · Power · Self · StS 2*  
    - **Base:** Poison triggers 1 additional time at the start of each enemy's turn.  
    - **Upgraded (+):** Poison triggers 2 additional times at the start of each enemy's turn.  
    - **Worker Spec:** Add `StatusId: 'accelerant'`. In `resolveSingleEnemyTurn`, tick Poison `1 + (combat.playerStatuses.accelerant ?? 0)` times in sequence; after EACH tick check `if ((enemy.statuses.poison ?? 0) <= 0 || enemy.hp <= 0 || combat.result !== 'ongoing') break;` so mid-tick death + `Corpse Explosion` never ticks dead enemies or executes their intent.

---

## 5. Sequential Worker Implementation Queue (26 Items + Engine Foundations)

| Order | `defId` | Card | Action | Key Touchpoints |
|---:|---|---|---|---|
| 0 | *(prereq)* | Engine Foundations | `[FIX]` | `onCardDiscarded` + Sly queue, `freeUntilPlayed`, `retainThisTurn`, `nightmareQueue`, `skillsPlayedThisTurn`, `costIncreasePerHpLoss`, `double_damage` |
| 1 | `si_leg_sweep` | Leg Sweep | `[REWORK]` | `silent.ts` (`single_enemy` Weak) |
| 2 | `si_leading_strike` | Leading Strike | `[NEW]` | `silent.ts` |
| 3 | `si_untouchable` | Untouchable | `[NEW]` | `silent.ts`, `combat.ts` (`sly`) |
| 4 | `si_flick_flack` | Flick-Flack | `[NEW]` | `silent.ts`, `combat.ts` (`sly` AoE) |
| 5 | `si_concentrate` | Concentrate | `[NEW]` | `silent.ts`, `combat.ts` (partial-hand discard safe) |
| 6 | `si_distraction` | Distraction | `[NEW]` | `silent.ts`, `combat.ts` (`add_random_card_to_hand` skill) |
| 7 | `si_expertise` | Expertise | `[NEW]` | `silent.ts`, `types.ts`, `combat.ts` (`draw_until_hand_size`) |
| 8 | `si_flechettes` | Flechettes | `[NEW]` | `silent.ts`, `types.ts`, `combat.ts` (`damage_per_skill_in_hand` + preview) |
| 9 | `si_heel_hook` | Heel Hook | `[NEW]` | `silent.ts`, `combat.ts` (Weak check → +1 Energy + Draw 1) |
| 10 | `si_infinite_blades` | Infinite Blades | `[NEW]` | `silent.ts`, `types.ts`, `combat.ts` (`infinite_blades` turn-start Shiv) |
| 11 | `si_masterful_stab` | Masterful Stab | `[NEW]` | `silent.ts`, `types.ts`, `combat.ts` (`costIncreasePerHpLoss`) |
| 12 | `si_reflex` | Reflex | `[NEW]` | `silent.ts`, `combat.ts` (`onCardDiscarded` draw 2/3) |
| 13 | `si_tactician` | Tactician | `[NEW]` | `silent.ts`, `combat.ts` (`onCardDiscarded` +1/2 Energy) |
| 14 | `si_setup` | Setup | `[NEW]` | `silent.ts`, `types.ts`, `combat.ts` (`setup_from_hand` + `freeUntilPlayed`) |
| 15 | `si_well_laid_plans` | Well-Laid Plans | `[NEW]` | `silent.ts`, `types.ts`, `combat.ts` (`retain_from_hand` end-of-turn) |
| 16 | `si_pinpoint` | Pinpoint | `[NEW]` | `silent.ts`, `types.ts`, `combat.ts` (`costReductionPerSkillThisTurn`) |
| 17 | `si_haze` | Haze | `[NEW]` | `silent.ts`, `combat.ts` (`sly` AoE Poison) |
| 18 | `si_a_thousand_cuts` | A Thousand Cuts | `[NEW]` | `silent.ts`, `types.ts`, `combat.ts` (`a_thousand_cuts` post-play AoE) |
| 19 | `si_bullet_time` | Bullet Time | `[NEW]` | `silent.ts`, `types.ts`, `combat.ts` (`no_draw` + hand `turnCostOverride = 0`) |
| 20 | `si_doppelganger` | Doppelganger | `[NEW]` | `silent.ts`, `combat.ts` (X-cost next-turn draw & energy) |
| 21 | `si_envenom` | Envenom | `[NEW]` | `silent.ts`, `types.ts`, `combat.ts` (unblocked Attack → Poison) |
| 22 | `si_nightmare` | Nightmare | `[NEW]` | `silent.ts`, `types.ts`, `combat.ts` (`nightmare_from_hand` + `nightmareQueue`) |
| 23 | `si_phantasmal_killer` | Phantasmal Killer | `[NEW]` | `silent.ts`, `types.ts`, `combat.ts` (`phantasmal` → `double_damage` + preview) |
| 24 | `si_tools_of_the_trade` | Tools of the Trade | `[NEW]` | `silent.ts`, `types.ts`, `combat.ts` (turn-start draw 1 + choose discard 1) |
| 25 | `si_unload` | Unload | `[NEW]` | `silent.ts`, `types.ts`, `combat.ts` (`discard_non_attacks`) |
| 26 | `si_accelerant` | Accelerant | `[NEW]` | `silent.ts`, `types.ts`, `combat.ts` (multi-tick Poison start of enemy turn) |

---

## 6. Card Design, Art & Layout QA Checklist (Required for Every Card)

Per `design/cards_ironclad.md` Section 6 and `instructions/game_design.md`, every Silent card **MUST** pass all three checks before sign-off:
1. **Art Matches Description & Theme:** Every Silent illustration in `soulslay/src/public/art/card_si_*.webp` visually depicts its exact name, card type, and effect with zero cross-class bleed (no Ironclad shields/fortresses, no Defect claws).
2. **Zero Duplicated Card Pictures:** All **83** Silent cards map 1-to-1 in `CARD_ART_MAP` (`soulslay/src/ui/artMap.ts`) to 83 unique `card_si_<slug>.webp` files (`uniqueArtCount === 83`).
3. **Card Text Placement, Contrast & No Clipping:** All 83 Silent cards (base & upgraded) fit cleanly inside the title ribbon, metallic type plaque, and parchment description box with `scrollHeight <= clientHeight` across desktop and responsive breakpoints.

---

## 7. Current Silent Card Audit Findings (58 Implemented / 83 Designed)

- **Missing Cards:** 25 StS 1+2 Silent cards missing (11 StS 1 Uncommons, 8 StS 1 Rares, 6 StS 2 additions), plus 1 StS fidelity rework (`si_leg_sweep` targeting) and 1 minor UID/copy fix (`si_endless_agony`).
- **Check (1) Art-to-Description Mismatches & Cross-Class Bleed (Critical):**
  - `si_crippling_cloud` currently resolves to `./art/card_defect_claw.webp` (Defect bleed caused by `id.includes('rip')` matching `c[rip]pling` in `artMap.ts`!).
  - The remaining 57 cards fall back to 9 generic shadow art pools, so card art does not match individual card descriptions.
- **Check (2) Duplicated Card Pictures (Critical):**
  - Only **10 unique art files** are used across all **58** existing Silent cards (48 cards share duplicates).
- **Check (3) Description Lengths & Layout:**
  - 6 existing Silent cards (11 base/upgraded entries) exceed 70 chars (`si_corpse_explosion` 84, `si_endless_agony` 83, `si_eviscerate` 77, `si_grand_finale` 77, `si_choke` 73, `si_malaise+` 71); Phase 5b's responsive `CardView.tsx` + `styles.css` scaling already handles up to 110+ chars cleanly, and all 25 new cards must keep descriptions concise (< 85 chars) and be verified in headless Chromium after implementation.

---

## 8. Queued Execution Plan for The Silent

1. **Doc Audit & Revision (NOW):** Independent critic audits `design/cards_silent.md` against `soulslay/src/engine/*.ts` and `data/cards/silent.ts`; revise doc to resolve every finding.
2. **Engine Foundations + 26 Silent Cards (Sequential Flash Do-Critic-Do):** Implement Engine Foundations + 26 Silent cards one at a time with 1 round of worker → independent Flash critic → improve per card, with full unit tests in `soulslay/src/tests/silent_cards.test.ts`.
3. **Unique Silent Card Art (83/83 Flash `image-generator`):** Generate 83 bespoke 4:3 dark-fantasy illustrations (`soulslay/src/public/art/card_si_*.webp`) matching Silent's emerald-poison / shadow-fog / steel-dagger aesthetic and wire 1-to-1 in `CARD_ART_MAP`.
