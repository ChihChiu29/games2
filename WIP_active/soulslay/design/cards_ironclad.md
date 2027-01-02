# Ironclad (Vanguard) — Complete StS 1 + StS 2 Card Design

> **Completion Status:** ✅ **89 / 89 Cards Implemented · 89 / 89 Unique 4:3 Card Art (`card_ic_*.webp`) Wired 1-to-1 · CardView Layout & Tests Verified (697/697 passing)**
> **Class:** Ironclad (`vanguard`)  
> **Starting HP:** 98 (`baseHp: 68` + `5 Vitality × 6`, per `classes.ts` & `attributes.ts`) · **Starting Relic:** Burning Blood (Heal 6 HP at end of combat)  
> **Starter Deck (10):** 5× Strike, 4× Defend, 1× Bash  
> **Legacy Vanguard Cards Policy:** `cards.ts` currently contains 6 legacy Soulslay-original `vanguard` cards (`searing_greatsword`, `crimson_whirlwind`, `iron_fortress`, `blood_oath`, `undying_vigor`, `reaper_slam`) that overlap with StS cards. They remain in `cards.ts` for save compatibility, marked `excludeFromRewards: true` (or kept legacy-only) so the active Ironclad reward/shop pool is cleanly the **89 StS 1+2 cards** below.
>
> **Core Archetypes:**
> 1. **Strength Scaling** — Inflame, Spot Weakness, Demon Form, Limit Break, Heavy Blade, Pummel, Twin Strike, Sword Boomerang, Whirlwind, Rupture, Dominate
> 2. **Exhaust Engine** — Feel No Pain, Dark Embrace, Corruption, True Grit, Burning Pact, Second Wind, Sever Soul, Fiend Fire, Exhume, Sentinel, Midnight
> 3. **Block / Juggernaut** — Barricade, Entrench, Body Slam, Impervious, Flame Barrier, Metallicize, Power Through, Unmovable, Colossus, Stone Armor
> 4. **Self-Harm / Blood Price** — Bloodletting, Offering, Hemokinesis, Combust, Brutality, Rupture, Blood for Blood, Breakthrough, Inferno, Crimson Mantle
> 5. **Vulnerable / Debuff Punishment** — Bash, Thunderclap, Uppercut, Shockwave, Dropkick, Tremble, Molten Fist, Bully, Dominate, Colossus
> 6. **Status / Wound Synergy** — Evolve, Fire Breathing, Power Through, Wild Strike, Reckless Charge, Immolate, Mark of Pain

**Status Legend:**
- `[IMPLEMENTED]` — Exists in `soulslay/src/data/cards/ironclad.ts` and matches spec
- `[FIX]` — Exists in `ironclad.ts` / `combat.ts` but has a bug that must be fixed
- `[REWORK]` — Exists in `ironclad.ts` but needs adjustment to match StS 1+2 spec
- `[NEW]` — Missing from `ironclad.ts`; ready for worker implementation

---

## 0. Prerequisite Engine Fixes (Must Land Before Card Workers)

1. **`GameState.bonusMaxHp: number` (`types.ts`, `game.ts`, `combat.ts`):**
   - `levelUpAttribute()` and `chooseEventOption()` currently overwrite `state.maxHp = computeMaxHp(cls.baseHp, state.attributes)`, wiping `Feed` Max HP gains.
   - Add `bonusMaxHp: number` (default `0`, hydrated safely in save load) to `GameState`. `gain_max_hp` increments both `state.bonusMaxHp += amount` and `state.maxHp += amount`. `computeMaxHp(...)` adds `state.bonusMaxHp`.
2. **`Fiend Fire` (`exhaust_hand_damage`) Infinite-Loop Fix (`combat.ts`):**
   - Snapshot `const toExhaust = combat.hand.splice(0)` BEFORE calling `onCardExhausted()` in a loop, so `Dark Embrace` (draws into hand) and `Dead Branch` (adds card to hand) do not cause an infinite loop.
3. **`Combust` Stacking Fix (`combat.ts`):**
   - Store `combust` as damage sum AND track `combust_stacks` (or a separate `combust_hp_loss` status, +1 per copy played) so playing 2 copies of `Combust` loses 2 HP (firing HP-loss hooks once per copy or 2 HP total) and deals 10/14 AoE damage.
4. **`CardInstance.turnCostOverride?: number` (`types.ts`, `combat.ts`):**
   - Used by `Infernal Blade` and `Mummified Hand` ("costs 0 **this turn**"). Cleared on all cards in hand/discard/draw at end of player turn. Takes precedence over normal cost & `combatCostDelta` (but `Corruption` still makes Skills 0).
5. **`CombatState` Tracking Fields (`types.ts`, `combat.ts`):**
   - `exhaustedCountThisCombat: number` — monotonic counter incremented in `onCardExhausted()` (NOT reduced by `Exhume`). Used by `Midnight`.
   - `firstCardBlockUsedThisTurn: boolean` — reset to `false` at start of each player turn. Used by `Unmovable`.
   - `hpLostThisTurn: number` — reset to `0` at start of each player turn.
6. **`drawCards(state, combat, registry, rng, count)` Refactor (`combat.ts`):**
   - Pass `state` and `registry` into `drawCards` so `Evolve` and `Fire Breathing` can inspect drawn card types (`status` / `curse`), queue follow-up draws (respecting `no_draw`, `MAX_HAND = 10`, and guarding against infinite re-entrant loops), and deal AoE damage with VFX.
7. **Unified HP-Loss Trigger Semantics (`losePlayerHp` & `applyDamageToPlayer`):**
   - **`Rupture` ("from a card"):** Fires on `losePlayerHp(..., { source: 'card' })` — includes `Bloodletting`, `Hemokinesis`, `Offering`, `Breakthrough`, `Brand`, `Combust`, `Brutality`, `Inferno`, `Crimson Mantle`, `Pain`, `Regret`, `Burn`, `Blue Candle`. Does NOT fire on enemy attacks, enemy `Thorns`, or `Beat of Death`.
   - **`Inferno` ("during your turn"):** Fires whenever player loses >0 HP (after Buffer/Tungsten Rod) during player's turn (including start-of-turn `Brutality`/`Inferno`/`Crimson Mantle` and end-of-turn `Combust`/`Burn`, and self-harm cards; NOT during enemy attack phase).
   - **Order:** `Buffer` cancels HP loss (0 lost → no triggers) → `Tungsten Rod` reduces HP loss by N (if reduced to 0 → no triggers) → `Beating Remnant` caps total HP lost this turn → if `actualLost > 0`, fire `blood_for_blood` cost reduction, `Rupture` (if `source === 'card'`), `Inferno` (if player turn), `Self-Forming Clay`, `Centennial Puzzle`, `Runic Cube`.

---

## 1. Starter Cards (3)

| # | `defId` | Card | Type | Cost (Upg) | Origin | Status |
|---|---|---|---|---|---|---|
| 1 | `ic_strike` | **Strike** | Attack | 1 (1) | StS 1+2 | `[IMPLEMENTED]` |
| 2 | `ic_defend` | **Defend** | Skill | 1 (1) | StS 1+2 | `[IMPLEMENTED]` |
| 3 | `ic_bash` | **Bash** | Attack | 2 (2) | StS 1+2 | `[IMPLEMENTED]` |

1. **Strike** (`ic_strike`) — *1 Energy · Attack · Single Enemy* — Base: 6 dmg. Upg: 9 dmg. Counts for `Perfected Strike` & `Strike Dummy`.
2. **Defend** (`ic_defend`) — *1 Energy · Skill · Self* — Base: 5 Block. Upg: 8 Block.
3. **Bash** (`ic_bash`) — *2 Energy · Attack · Single Enemy* — Base: 8 dmg, 2 Vulnerable. Upg: 10 dmg, 3 Vulnerable.

---

## 2. Common Cards (24 — 20 StS 1 + 4 StS 2)

### 2.1 StS 1 Commons (20)
4. **Anger** (`ic_anger`) `[IMPLEMENTED]` — *0 · Attack · Single* — 6 (8) dmg. Add a copy to discard pile.
5. **Armaments** (`ic_armaments`) `[IMPLEMENTED]` — *1 · Skill · Self* — 5 Block. Upgrade 1 (ALL) card(s) in hand for combat.
6. **Body Slam** (`ic_body_slam`) `[IMPLEMENTED]` — *1 (0) · Attack · Single* — Deal damage equal to current Block.
7. **Clash** (`ic_clash`) `[IMPLEMENTED]` — *0 · Attack · Single* — Only playable if every card in hand is an Attack. 14 (18) dmg.
8. **Cleave** (`ic_cleave`) `[IMPLEMENTED]` — *1 · Attack · All* — 8 (11) dmg to ALL enemies.
9. **Clothesline** (`ic_clothesline`) `[IMPLEMENTED]` — *2 · Attack · Single* — 12 (14) dmg, 2 (3) Weak.
10. **Flex** (`ic_flex`) `[IMPLEMENTED]` — *0 · Skill · Self* — Gain 2 (4) Strength; lose 2 (4) Strength at end of turn.
11. **Havoc** (`ic_havoc`) `[IMPLEMENTED]` — *1 (0) · Skill · Self* — Play top card of draw pile and Exhaust it.
12. **Headbutt** (`ic_headbutt`) `[IMPLEMENTED]` — *1 · Attack · Single* — 9 (12) dmg. Put a card from discard on top of draw pile.
13. **Heavy Blade** (`ic_heavy_blade`) `[IMPLEMENTED]` — *2 · Attack · Single* — 14 dmg. Strength affects it 3 (5) times.
14. **Iron Wave** (`ic_iron_wave`) `[IMPLEMENTED]` — *1 · Attack · Single* — 5 (7) Block, 5 (7) dmg.
15. **Perfected Strike** (`ic_perfected_strike`) `[IMPLEMENTED]` — *2 · Attack · Single* — 6 dmg + 2 (3) per card containing "Strike".
16. **Pommel Strike** (`ic_pommel_strike`) `[IMPLEMENTED]` — *1 · Attack · Single* — 9 (10) dmg, Draw 1 (2).
17. **Shrug It Off** (`ic_shrug_it_off`) `[IMPLEMENTED]` — *1 · Skill · Self* — 8 (11) Block, Draw 1.
18. **Sword Boomerang** (`ic_sword_boomerang`) `[IMPLEMENTED]` — *1 · Attack · Random* — 3 dmg to a random enemy 3 (4) times.
19. **Thunderclap** (`ic_thunderclap`) `[IMPLEMENTED]` — *1 · Attack · All* — 4 (7) dmg & 1 Vulnerable to ALL enemies.
20. **True Grit** (`ic_true_grit`) `[IMPLEMENTED]` — *1 · Skill · Self* — 7 (9) Block. Exhaust 1 random (chosen) card in hand.
21. **Twin Strike** (`ic_twin_strike`) `[IMPLEMENTED]` — *1 · Attack · Single* — 5 (7) dmg twice.
22. **Warcry** (`ic_warcry`) `[IMPLEMENTED]` — *0 · Skill · Self · Exhaust* — Draw 1 (2), put a card from hand on top of draw pile. Exhaust.
23. **Wild Strike** (`ic_wild_strike`) `[IMPLEMENTED]` — *1 · Attack · Single* — 12 (17) dmg. Shuffle a Wound into draw pile.

### 2.2 StS 2 Commons (4)
24. **Breakthrough** (`ic_breakthrough`) `[NEW]` — *1 Energy · Attack · All Enemies · StS 2*  
    - **Base:** Lose 1 HP (`source: 'card'`). Deal 9 damage to ALL enemies.  
    - **Upgraded (+):** Lose 1 HP. Deal 13 damage to ALL enemies.  
    - **Art / `artMap.ts`:** Map `ic_breakthrough` (fire/cleave slash art).  
    - **Worker Spec:** `{ kind: 'lose_hp', amount: 1 }`, `{ kind: 'damage', amount: 9 }` (`target: 'all_enemies'`).
25. **Molten Fist** (`ic_molten_fist`) `[REWORK]` — *1 Energy · Attack · Single Enemy · Exhaust · StS 2*  
    - **Base:** Deal 10 damage. Double the target's Vulnerable. Exhaust.  
    - **Upgraded (+):** Deal 14 damage. Double the target's Vulnerable. Exhaust.  
    - **Worker Spec:** Change rarity in `ironclad.ts` from `'uncommon'` → `'common'`, set `exhaust: true`, use existing `{ kind: 'double_status', status: 'vulnerable', target: 'target' }` (no new EffectStep needed!).
26. **Tremble** (`ic_tremble`) `[NEW]` — *1 Energy · Skill · Single Enemy · Exhaust · StS 2*  
    - **Base:** Apply 3 Vulnerable. Exhaust.  
    - **Upgraded (+):** Apply 4 Vulnerable. Exhaust.  
    - **Worker Spec:** `{ kind: 'apply_status', status: 'vulnerable', amount: 3, target: 'target' }`, `exhaust: true`.
27. **Stone Armor** (`ic_stone_armor`) `[IMPLEMENTED]` — *1 Energy · Skill · Self · Soulslay Adaptation of StS 2*  
    - **Base:** Gain 6 Block and 2 Plated Armor.  
    - **Upgraded (+):** Gain 9 Block and 2 Plated Armor.  
    - *(Note: Adapted from StS 2's Plating Power into a repeatable Skill for Soulslay's Block loop.)*

---

## 3. Uncommon Cards (42 — 36 StS 1 + 6 StS 2)

### 3.1 StS 1 Uncommons (36)
28. **Battle Trance** (`ic_battle_trance`) `[IMPLEMENTED]` — *0 · Skill · Self* — Draw 3 (4). Cannot draw more cards this turn.
29. **Blood for Blood** (`ic_blood_for_blood`) `[IMPLEMENTED]` — *4 (3) · Attack · Single* — Costs 1 less per HP-loss this combat. 18 (22) dmg.
30. **Bloodletting** (`ic_bloodletting`) `[IMPLEMENTED]` — *0 · Skill · Self* — Lose 3 HP. Gain 2 (3) Energy.
31. **Burning Pact** (`ic_burning_pact`) `[IMPLEMENTED]` — *1 · Skill · Self* — Exhaust 1 card. Draw 2 (3).
32. **Carnage** (`ic_carnage`) `[IMPLEMENTED]` — *2 · Attack · Single · Ethereal* — 20 (28) dmg.
33. **Combust** (`ic_combust`) `[FIX]` — *1 · Power · Self* — At end of turn, lose 1 HP per copy played and deal 5 (7) damage to ALL enemies. *(Fix stacking in `combat.ts`.)*
34. **Dark Embrace** (`ic_dark_embrace`) `[IMPLEMENTED]` — *2 (1) · Power · Self* — Whenever a card is Exhausted, draw 1 card.
35. **Disarm** (`ic_disarm`) `[IMPLEMENTED]` — *1 · Skill · Single · Exhaust* — Enemy loses 2 (3) Strength. Exhaust.
36. **Dropkick** (`ic_dropkick`) `[IMPLEMENTED]` — *1 · Attack · Single* — 5 (8) dmg. If enemy is Vulnerable, gain 1 Energy and draw 1 card.
37. **Dual Wield** (`ic_dual_wield`) `[NEW]` — *1 Energy · Skill · Self · StS 1*  
    - **Base:** Choose an Attack or Power in your hand; add 1 copy of it to your hand.  
    - **Upgraded (+):** Add 2 copies of it to your hand.  
    - **Worker Spec:** Add `{ kind: 'choose_dual_wield', copies: number }` and `CombatChoiceKind: 'dual_wield_from_hand'`. Filter candidates to `def.type === 'attack' || def.type === 'power'` (excluding self). If 0 valid candidates, safe no-op with combat log. If 1 candidate, auto-apply (or let player confirm). Each copy clones `defId`, `upgrades`, `combatDamageDelta`, `combatBlockDelta`, `combatCostDelta` with a fresh `uid`. Respect `MAX_HAND = 10` (excess copies go to discard pile).
38. **Entrench** (`ic_entrench`) `[IMPLEMENTED]` — *2 (1) · Skill · Self* — Double your current Block.
39. **Evolve** (`ic_evolve`) `[NEW]` — *1 Energy · Power · Self · StS 1+2*  
    - **Base:** Whenever you draw a Status card, draw 1 card.  
    - **Upgraded (+):** Draw 2 cards.  
    - **Worker Spec:** Add `StatusId: 'evolve'`. In `drawCards()` (after refactoring signature to receive `state, registry`), when a drawn card has `def.type === 'status'` and `player.statuses.evolve > 0` and `!player.statuses.no_draw`, queue `player.statuses.evolve` additional draws (bounded by draw+discard availability and `MAX_HAND = 10`, with a loop guard so chained status draws cannot infinite-loop).
40. **Feel No Pain** (`ic_feel_no_pain`) `[IMPLEMENTED]` — *1 · Power · Self* — Whenever a card is Exhausted, gain 3 (4) Block.
41. **Fire Breathing** (`ic_fire_breathing`) `[NEW]` — *1 Energy · Power · Self · StS 1+2*  
    - **Base:** Whenever you draw a Status or Curse card, deal 6 damage to ALL enemies.  
    - **Upgraded (+):** Deal 10 damage to ALL enemies.  
    - **Worker Spec:** Add `StatusId: 'fire_breathing'`. In `drawCards()`, when a drawn card has `def.type === 'status' || def.type === 'curse'` and `player.statuses.fire_breathing > 0`, deal `player.statuses.fire_breathing` damage to all living enemies (with AoE VFX and victory check).
42. **Flame Barrier** (`ic_flame_barrier`) `[IMPLEMENTED]` — *2 · Skill · Self* — 12 (16) Block. Reflect 4 (6) damage when attacked this turn.
43. **Ghostly Armor** (`ic_ghostly_armor`) `[IMPLEMENTED]` — *1 · Skill · Self · Ethereal* — 10 (13) Block.
44. **Hemokinesis** (`ic_hemokinesis`) `[IMPLEMENTED]` — *1 · Attack · Single* — Lose 2 HP. 15 (20) dmg.
45. **Infernal Blade** (`ic_infernal_blade`) `[NEW]` — *1 (0) Energy · Skill · Self · Exhaust · StS 1*  
    - **Base:** Add a random Ironclad Attack to your hand. It costs 0 this turn. Exhaust.  
    - **Upgraded (+):** Cost reduced to 0.  
    - **Worker Spec:** Add `{ kind: 'add_random_card_to_hand', cardType: 'attack', archetype: 'vanguard', zeroCostThisTurn: true }`. Pool: all `vanguard` Attack cards with `rarity !== 'starter' && rarity !== 'special'` and excluding meta-healing/Max-HP cards (`ic_feed`, `ic_reaper`) and legacy retired cards. Set `turnCostOverride: 0` on the created `CardInstance`. Respect `MAX_HAND = 10` (overflow to discard).
46. **Inflame** (`ic_inflame`) `[IMPLEMENTED]` — *1 · Power · Self* — Gain 2 (3) Strength.
47. **Intimidate** (`ic_intimidate`) `[IMPLEMENTED]` — *0 · Skill · All · Exhaust* — Apply 1 (2) Weak to ALL enemies. Exhaust.
48. **Metallicize** (`ic_metallicize`) `[IMPLEMENTED]` — *1 · Power · Self* — End of turn: gain 3 (4) Block.
49. **Power Through** (`ic_power_through`) `[IMPLEMENTED]` — *1 · Skill · Self* — Add 2 Wounds to hand. Gain 15 (20) Block.
50. **Pummel** (`ic_pummel`) `[IMPLEMENTED]` — *1 · Attack · Single · Exhaust* — 2 dmg × 4 (5) hits. Exhaust.
51. **Rage** (`ic_rage`) `[IMPLEMENTED]` — *0 · Skill · Self* — Whenever you play an Attack this turn, gain 3 (5) Block.
52. **Rampage** (`ic_rampage`) `[IMPLEMENTED]` — *1 · Attack · Single* — 8 dmg; permanently +5 (8) dmg this combat.
53. **Reckless Charge** (`ic_reckless_charge`) `[IMPLEMENTED]` — *0 · Attack · Single* — 7 (10) dmg. Shuffle a Dazed into draw pile.
54. **Rupture** (`ic_rupture`) `[NEW]` — *1 Energy · Power · Self · StS 1+2*  
    - **Base:** Whenever you lose HP from a card, gain 1 Strength.  
    - **Upgraded (+):** Gain 2 Strength.  
    - **Worker Spec:** Add `StatusId: 'rupture'`. In `losePlayerHp()` when `actualLost > 0 && source === 'card'` and `player.statuses.rupture > 0`, add `player.statuses.rupture` Strength to player. (Also ensure `Burn` end-of-turn damage routes through `losePlayerHp` with `source: 'card'` or triggers `rupture` when HP is lost.)
55. **Searing Blow** (`ic_searing_blow`) `[IMPLEMENTED]` — *2 · Attack · Single* — 12 dmg; can be upgraded up to +5 at Bonfire (+6/upgrade; Soulslay balance cap since Souls allow repeatable forging).
56. **Second Wind** (`ic_second_wind`) `[IMPLEMENTED]` — *1 · Skill · Self* — Exhaust all non-Attack cards in hand; gain 5 (7) Block per card.
57. **Seeing Red** (`ic_seeing_red`) `[IMPLEMENTED]` — *1 (0) · Skill · Self · Exhaust* — Gain 2 Energy. Exhaust.
58. **Sentinel** (`ic_sentinel`) `[IMPLEMENTED]` — *1 · Skill · Self* — 5 (8) Block. If Exhausted, gain 2 (3) Energy.
59. **Sever Soul** (`ic_sever_soul`) `[IMPLEMENTED]` — *2 · Attack · Single* — Exhaust all non-Attack cards in hand. 16 (22) dmg.
60. **Shockwave** (`ic_shockwave`) `[IMPLEMENTED]` — *2 · Skill · All · Exhaust* — 3 (5) Weak & 3 (5) Vulnerable to ALL enemies. Exhaust.
61. **Spot Weakness** (`ic_spot_weakness`) `[IMPLEMENTED]` — *1 · Skill · Single* — If enemy intends to attack, gain 3 (4) Strength.
62. **Uppercut** (`ic_uppercut`) `[IMPLEMENTED]` — *2 · Attack · Single* — 13 dmg, 1 (2) Weak, 1 (2) Vulnerable.
63. **Whirlwind** (`ic_whirlwind`) `[IMPLEMENTED]` — *X · Attack · All* — Deal 5 (8) dmg to ALL enemies X times.

### 3.2 StS 2 Uncommons (6)
64. **Bully** (`ic_bully`) `[NEW]` — *0 Energy · Attack · Single Enemy · StS 2*  
    - **Base:** Deal 4 damage. Deals 2 additional damage for each stack of Vulnerable on the target.  
    - **Upgraded (+):** Deal 4 damage + 3 per Vulnerable stack.  
    - **Worker Spec:** Add `{ kind: 'damage_plus_per_status', base: number, status: 'vulnerable', perStack: number }`. Scales with Strength & Vulnerable normally, and update `computeLiveCardMetrics()` so card damage preview reflects the target's Vulnerable stacks.
65. **Colossus** (`ic_colossus`) `[NEW]` — *1 Energy · Skill · Self · StS 2*  
    - **Base:** Gain 5 Block. Take 50% less damage from Vulnerable enemies until your next turn.  
    - **Upgraded (+):** Gain 8 Block. Same mitigation.  
    - **Worker Spec:** Add `StatusId: 'colossus'` (boolean flag `1`, does NOT stack multiplicatively to 75% on double-play). Cleared at **start of next player turn** (alongside `flame_barrier`, NOT in `beginEnemyTurnPhase`). In BOTH `previewEnemyIntentDamage()` AND `applyDamageToPlayer()` (when `opts.attackerEnemy?.statuses.vulnerable > 0`), multiply damage by `0.5` (`Math.floor(dmg * 0.5)`).
66. **Dominate** (`ic_dominate`) `[NEW]` — *1 Energy · Skill · Single Enemy · Exhaust · StS 2*  
    - **Base:** Gain 1 Strength for each stack of Vulnerable on the target. Exhaust.  
    - **Upgraded (+):** Remove Exhaust (`exhaust: false`).  
    - **Worker Spec:** Add `{ kind: 'strength_per_target_status', status: 'vulnerable', perStack: 1 }`. If target has 0 Vulnerable, safe no-op.
67. **Inferno** (`ic_inferno`) `[NEW]` — *1 Energy · Power · Self · StS 2*  
    - **Base:** At the start of your turn, lose 1 HP. Whenever you lose HP during your turn, deal 6 damage to ALL enemies.  
    - **Upgraded (+):** Deal 9 damage to ALL enemies per HP-loss trigger.  
    - **Worker Spec:** Add `StatusId: 'inferno'` (stores AoE damage sum, e.g., `6` or `9`) and `StatusId: 'inferno_stacks'` (stores count of copies played for start-of-turn HP loss, 1 HP per copy). At start of player turn, lose `inferno_stacks` HP (`source: 'card'`, triggering `Inferno` & `Rupture`!). Whenever player loses >0 HP during player turn (`combat.phase === 'player_turn'` or end-of-player-turn `Combust`/`Burn`), deal `player.statuses.inferno` damage to ALL living enemies.
68. **Vicious** (`ic_vicious`) `[NEW]` — *1 Energy · Power · Self · StS 2*  
    - **Base:** Whenever you apply Vulnerable to an enemy, draw 1 card.  
    - **Upgraded (+):** Innate (`innate: true`).  
    - **Worker Spec:** Add `StatusId: 'vicious'`. Trigger ONLY when `addStatus(enemy, 'vulnerable', amt)` returns `true` (i.e. NOT self-Vulnerable from `Berserk`, and NOT blocked by enemy `Artifact`). For AoE Vulnerable (`Thunderclap`, `Shockwave`), draws `vicious` cards per enemy that actually received Vulnerable (faithful to StS 2).
69. **Brand** (`ic_brand`) `[NEW]` — *0 Energy · Skill · Self · StS 2*  
    - **Base:** Lose 1 HP. Exhaust 1 chosen card in your hand. Gain 1 Strength.  
    - **Upgraded (+):** Lose 1 HP. Exhaust 1 chosen card in your hand. Gain 2 Strength.  
    - **Worker Spec:** Steps: `{ kind: 'lose_hp', amount: 1 }`, `{ kind: 'choose_exhaust', count: 1 }`, `{ kind: 'apply_status', status: 'strength', amount: 1, target: 'self' }`. **Empty-hand edge case:** Playable even with 0 other cards in hand — loses 1 HP, skips Exhaust if hand is empty, still grants Strength!

---

## 4. Rare Cards (20 — 16 StS 1 + 4 StS 2)

### 4.1 StS 1 Rares (16)
70. **Barricade** (`ic_barricade`) `[IMPLEMENTED]` — *3 (2) · Power · Self* — Block is not removed at start of turn.
71. **Berserk** (`ic_berserk`) `[IMPLEMENTED]` — *0 · Power · Self* — Gain 2 (1) Vulnerable. +1 Energy at start of each turn.
72. **Bludgeon** (`ic_bludgeon`) `[IMPLEMENTED]` — *3 · Attack · Single* — 32 (42) dmg.
73. **Brutality** (`ic_brutality`) `[NEW]` — *0 Energy · Power · Self · StS 1*  
    - **Base:** At the start of your turn, lose 1 HP and draw 1 card.  
    - **Upgraded (+):** Innate (`innate: true`).  
    - **Worker Spec:** Add `StatusId: 'brutality'`. At start of player turn (after turn reset, before/with draw), for each stack of `brutality`: lose 1 HP (`source: 'card'`, triggering `Rupture`/`Inferno`) and draw 1 card.
74. **Corruption** (`ic_corruption`) `[NEW]` — *3 (2) Energy · Power · Self · StS 1+2*  
    - **Base:** Skills cost 0. Whenever you play a Skill, Exhaust it.  
    - **Upgraded (+):** Cost reduced to 2.  
    - **Worker Spec:** Add `StatusId: 'corruption'`.
      - In `getEffectiveCardCost()`: if `combat.player.statuses.corruption > 0 && def.type === 'skill' && !def.xCost`, return `0` (overrides `combatCostDelta`, `turnCostOverride`, and `Snecko Eye` randomized cost). X-cost Skills still spend all Energy, and Regent `starCost` Skills still cost Stars, but both Exhaust on play.
      - In `finalizePlayedCard()` / play resolution: if `combat.player.statuses.corruption > 0 && def.type === 'skill'`, force `exhaust = true`.
75. **Demon Form** (`ic_demon_form`) `[IMPLEMENTED]` — *3 · Power · Self* — Start of turn: gain 2 (3) Strength.
76. **Double Tap** (`ic_double_tap`) `[IMPLEMENTED]` — *1 · Skill · Self* — Next 1 (2) Attack(s) this turn are played twice.
77. **Exhume** (`ic_exhume`) `[NEW]` — *1 (0) Energy · Skill · Self · Exhaust · StS 1+2*  
    - **Base:** Put a card from your Exhaust pile into your hand. Exhaust.  
    - **Upgraded (+):** Cost reduced to 0.  
    - **Worker Spec:** Add `{ kind: 'choose_exhume', count: 1 }` and `CombatChoiceKind: 'exhume_from_exhaust'`. Candidates: `combat.exhaustPile.filter(c => c.defId !== 'ic_exhume')`. If 0 valid candidates (or hand is at `MAX_HAND = 10`), safe no-op with combat log. Move selected card from `exhaustPile` to `hand`.
78. **Feed** (`ic_feed`) `[IMPLEMENTED]` — *1 · Attack · Single · Exhaust* — 10 (12) dmg. If Fatal, +3 (4) Max HP (persisted via `bonusMaxHp`). Exhaust.
79. **Fiend Fire** (`ic_fiend_fire`) `[FIX]` — *2 · Attack · Single · Exhaust* — Exhaust hand; deal 7 (10) dmg per card. Exhaust. *(Fix snapshot bug so `Dark Embrace`/`Dead Branch` can't infinite-loop.)*
80. **Immolate** (`ic_immolate`) `[IMPLEMENTED]` — *2 · Attack · All* — 21 (28) dmg to ALL. Add a Burn to discard.
81. **Impervious** (`ic_impervious`) `[IMPLEMENTED]` — *2 · Skill · Self · Exhaust* — 30 (40) Block. Exhaust.
82. **Juggernaut** (`ic_juggernaut`) `[IMPLEMENTED]` — *2 · Power · Self* — Whenever you gain Block, deal 5 (7) dmg to a random enemy.
83. **Limit Break** (`ic_limit_break`) `[IMPLEMENTED]` — *1 · Skill · Self · Exhaust* — Double Strength. Upg: removes Exhaust.
84. **Offering** (`ic_offering`) `[IMPLEMENTED]` — *0 · Skill · Self · Exhaust* — Lose 6 HP, +2 Energy, Draw 3 (5). Exhaust.
85. **Reaper** (`ic_reaper`) `[IMPLEMENTED]` — *2 · Attack · All · Exhaust* — 4 (5) dmg to ALL; heal unblocked dmg dealt. Exhaust.

### 4.2 StS 2 Rares & Soulslay Hybrids (4)
86. **Crimson Mantle** (`ic_crimson_mantle`) `[REWORK]` — *1 Energy · Power · Self · StS 2*  
    - **Base:** At the start of your turn, lose 1 HP and gain 8 Block.  
    - **Upgraded (+):** At the start of your turn, lose 1 HP and gain 11 Block.  
    - **Worker Spec:** Add `StatusId: 'crimson_mantle'` (Block sum) and `crimson_mantle_stacks` (HP loss count). Rework `ic_crimson_mantle` in `ironclad.ts` from Plated Armor + Regen to applying `crimson_mantle` (8/11) + `crimson_mantle_stacks` (1). At start of player turn, lose `crimson_mantle_stacks` HP (`source: 'card'`) and gain `crimson_mantle` Block (`source: 'other'`).
87. **Unmovable** (`ic_unmovable`) `[NEW]` — *2 (1) Energy · Power · Self · StS 2*  
    - **Base:** The first time you gain Block from a card each turn, double the amount gained.  
    - **Upgraded (+):** Cost reduced to 1.  
    - **Worker Spec:** Add `StatusId: 'unmovable'` (non-stacking boolean `1`; playing a second copy does not quadruple). Update `gainPlayerBlock(combat, amount, source: 'card' | 'other')`. When `source === 'card' && amount > 0 && player.statuses.unmovable > 0 && !combat.firstCardBlockUsedThisTurn`, double `amount` and set `combat.firstCardBlockUsedThisTurn = true`. Does NOT double `Entrench` (`double_block`), Relic Block, Power Block (`Metallicize`, `Feel No Pain`, `Crimson Mantle`), or Endurance Block; DOES double `Iron Wave`, `Second Wind`, `Impervious`, `Shrug It Off`, etc. Update `previewCardBlock()` / `computeLiveCardMetrics()` to show doubled Block while `!combat.firstCardBlockUsedThisTurn`.
88. **Midnight** (`ic_midnight`) `[NEW]` — *6 (5) Energy · Attack · Single Enemy · Soulslay Original (Exhaust Payoff)*  
    - **Base:** Costs 1 less Energy for each card Exhausted this combat (`combat.exhaustedCountThisCombat`). Deal 28 damage.  
    - **Upgraded (+):** Base cost 5. Deal 36 damage.  
    - **Worker Spec:** Add `costReductionPerExhaust?: boolean` on `CardDef` (mirroring `costReductionPerHpLoss` used by `Blood for Blood`). In `getEffectiveCardCost()`, subtract `combat.exhaustedCountThisCombat` (floored at 0).
89. **Tear Asunder** (`ic_tear_asunder`) `[IMPLEMENTED]` — *2 Energy · Attack · Single Enemy · Soulslay Hybrid (inspired by StS 2)*  
    - **Base:** Deal 10 damage twice. Apply 4 Bleed.  
    - **Upgraded (+):** Deal 14 damage twice. Apply 4 Bleed.

---

## 5. Worker Implementation Queue (20 Items Total)

| Order | `defId` | Card | Action | Key Touchpoints |
|---:|---|---|---|---|
| 0 | *(prereq)* | Engine Foundations | `[FIX]` | `bonusMaxHp`, `Fiend Fire` snapshot, `Combust` stacks, `turnCostOverride`, `exhaustedCountThisCombat`, `firstCardBlockUsedThisTurn`, `drawCards` signature, `losePlayerHp` source |
| 1 | `ic_breakthrough` | Breakthrough | `[NEW]` | `ironclad.ts`, `artMap.ts` |
| 2 | `ic_molten_fist` | Molten Fist | `[REWORK]` | `ironclad.ts` (`common`, `exhaust`, `double_status`) |
| 3 | `ic_tremble` | Tremble | `[NEW]` | `ironclad.ts`, `artMap.ts` |
| 4 | `ic_bully` | Bully | `[NEW]` | `ironclad.ts`, `types.ts`, `combat.ts` (`damage_plus_per_status` + preview), `artMap.ts` |
| 5 | `ic_dominate` | Dominate | `[NEW]` | `ironclad.ts`, `types.ts`, `combat.ts` (`strength_per_target_status`), `artMap.ts` |
| 6 | `ic_colossus` | Colossus | `[NEW]` | `ironclad.ts`, `types.ts`, `combat.ts` (`colossus` + `previewEnemyIntentDamage`), `artMap.ts` |
| 7 | `ic_brand` | Brand | `[NEW]` | `ironclad.ts`, `combat.ts` (empty-hand safe), `artMap.ts` |
| 8 | `ic_rupture` | Rupture | `[NEW]` | `ironclad.ts`, `types.ts`, `combat.ts` (`rupture` on card HP loss), `artMap.ts` |
| 9 | `ic_brutality` | Brutality | `[NEW]` | `ironclad.ts`, `types.ts`, `combat.ts` (`brutality` start-of-turn), `artMap.ts` |
| 10 | `ic_crimson_mantle` | Crimson Mantle | `[REWORK]` | `ironclad.ts`, `types.ts`, `combat.ts` (`crimson_mantle` start-of-turn) |
| 11 | `ic_inferno` | Inferno | `[NEW]` | `ironclad.ts`, `types.ts`, `combat.ts` (`inferno` + `inferno_stacks`), `artMap.ts` |
| 12 | `ic_vicious` | Vicious | `[NEW]` | `ironclad.ts`, `types.ts`, `combat.ts` (`vicious` on enemy Vulnerable applied), `artMap.ts` |
| 13 | `ic_evolve` | Evolve | `[NEW]` | `ironclad.ts`, `types.ts`, `combat.ts` (`evolve` in `drawCards`), `artMap.ts` |
| 14 | `ic_fire_breathing` | Fire Breathing | `[NEW]` | `ironclad.ts`, `types.ts`, `combat.ts` (`fire_breathing` in `drawCards`), `artMap.ts` |
| 15 | `ic_dual_wield` | Dual Wield | `[NEW]` | `ironclad.ts`, `types.ts`, `combat.ts` (`dual_wield_from_hand`), `artMap.ts` |
| 16 | `ic_infernal_blade` | Infernal Blade | `[NEW]` | `ironclad.ts`, `types.ts`, `combat.ts` (`add_random_card_to_hand` + `turnCostOverride`), `artMap.ts` |
| 17 | `ic_corruption` | Corruption | `[NEW]` | `ironclad.ts`, `types.ts`, `combat.ts` (`corruption` 0-cost & force Exhaust Skills), `artMap.ts` |
| 18 | `ic_exhume` | Exhume | `[NEW]` | `ironclad.ts`, `types.ts`, `combat.ts` (`exhume_from_exhaust`), `artMap.ts` |
| 19 | `ic_unmovable` | Unmovable | `[NEW]` | `ironclad.ts`, `types.ts`, `combat.ts` (`gainPlayerBlock(source)` + preview), `artMap.ts` |
| 20 | `ic_midnight` | Midnight | `[NEW]` | `ironclad.ts`, `types.ts`, `combat.ts` (`costReductionPerExhaust`), `artMap.ts` |

---

## 6. Card Design, Art & Layout QA Checklist (Required for Every Card)

Every card added or revised in Soulslay (Ironclad and all future classes) **MUST** pass these three checks before sign-off:

1. **Art Matches Description & Theme:**
   - Every card's illustration in `soulslay/src/public/art/` must visually depict its actual name, card type, and mechanical effect (e.g., `Body Slam` shows a heavy armored shield-bash, not fire; `Feed` shows devouring/flesh, not an Estus flask; `Thunderclap` shows a shockwave/clap, not Defect lightning; `Flex` / `Limit Break` / `Entrench` don't share generic shields or swords).
   - No cross-class art reuse (e.g., Ironclad cards must not fall back to Defect/Necrobinder/Colorless art like `card_defect_lightning.webp`, `card_grave_echo.webp`, `card_wither_hex.webp`, `card_doom.webp`, or `card_estus_sip.webp`).
2. **Zero Duplicated Card Pictures:**
   - Every distinct card (`defId`) must have its **own unique** artwork file mapped explicitly in `CARD_ART_MAP` (`soulslay/src/ui/artMap.ts`).
   - Hash/archetype fallback pools (`ATTACK_ART_BY_ARCH`, `DEFENSE_ART_BY_ARCH`, `POWER_ART_BY_ARCH`) are temporary scaffolding only—a finished class roster must have **1 unique art asset per card** (`uniqueArtCount === cardCount`).
3. **Card Text Placement, Contrast & No Clipping:**
   - **Title Ribbon (`.illus-title`):** Must sit centered inside the painted top ribbon for all 3 frames (`attack`, `skill`, `power`) without touching the upper frame border or truncating with `...` (including upgraded `+` names at standard `150×214px` and compact `134×191px` sizes).
   - **Type Plaque (`.illus-type-label`):** Text (`ATTACK` / `SKILL` / `POWER` + any tags like `EXH`, `INN`, `ETH`, `+5`) must fit horizontally **inside** the painted metallic center plaque (~36%–64% width), never spilling onto the dark frame border.
   - **Description Parchment (`.illus-desc`):** Text must sit cleanly **below** the plaque's lower ornamental tip (`~68.5%` on Power, `~67.5%` on Attack/Skill) and **above** the bottom parchment edge (`~91%`), with **zero silent scroll clipping** (`scrollHeight <= clientHeight`) on all cards—including 70–110+ char descriptions (either tighten copy, expand `.illus-desc` bounds to match the parchment, or auto-scale font size for long descriptions).

---

## 7. Ironclad Card Audit Findings (88 Implemented / 89 Designed)

- **Missing Card Caught:** `ic_breakthrough` (**Breakthrough**) is still missing from `soulslay/src/data/cards/ironclad.ts` (currently 88 cards instead of 89).
- **Check (1) Art-to-Description Mismatches (Critical):**
  - 69 of 88 cards rely on keyword/hash fallbacks in `artMap.ts`, causing severe semantic mismatches:
    - **Fire (`card_pyre.webp`) on non-fire cards:** `Body Slam`, `Clothesline`, `Headbutt`, `Perfected Strike`, `Pommel Strike`, `Sword Boomerang`, `Carnage`, `Dropkick`, `Juggernaut`.
    - **Shield (`card_guard.webp` / `card_ic_defend.webp`) on non-block Skills:** `Flex`, `Havoc`, `Limit Break`, `Warcry`, `Battle Trance`, `Disarm`, `Intimidate`, `Spot Weakness`.
    - **Cross-class art bleed:** `Thunderclap` → `card_defect_lightning.webp`; `Corruption` & `Tremble` → `card_wither_hex.webp`; `Exhume` → `card_grave_echo.webp`; `Feed` → `card_estus_sip.webp`; `Reaper` → `card_doom.webp`.
- **Check (2) Duplicated Card Pictures (Critical):**
  - Only **15 unique art files** are used across all **88** Ironclad cards (73 cards share duplicates):
    - `card_pyre.webp` (**20×**), `card_blood_oath.webp` (**13×**), `card_undying_vigor.webp` (**9×**), `card_guard.webp` (**8×**), `card_ic_defend.webp` (**7×**), `card_heavy_cleave.webp` (**6×**), `card_strike.webp` (**5×**), `card_crimson_whirlwind.webp` (**5×**), `card_iron_fortress.webp` (**5×**), `card_reaper_slam.webp` (**4×**), `card_wither_hex.webp` (**2×**), plus 4 single-use cross-class files (`1×` each).
- **Check (3) Text Placement & Overflow (`CardView.tsx` + `styles.css`):**
  - **Type Plaque Spill:** `.illus-type-label` spans `left: 18%; right: 18%` (64% width), while the painted metal plaque is only ~28% wide (`36%–64%`). Cards with tag hints (`EXH`, `INN`, `ETH`, `+5`, e.g., `Searing Blow`, `Brutality+`, `Infernal Blade`, `Fiend Fire`, `Offering`) overflow past the plaque's edges onto the frame. Vertically, `top: 57.8%` sits slightly high on `skill` and `power` frames.
  - **Description Top Overlap & Bottom Clipping:** `.illus-desc` (`top: 65.5%; bottom: 13.0%` → `46px` tall on `150×214px`) starts above the plaque's lower ornamental tip (`67.5%–68.5%`) and wastes ~4.5% of parchment at the bottom (parchment extends to ~91%). At `9.4px` font (`~11.1px/line`, max ~3.8 lines), **13 cards >70 chars** (worst: `Inferno` 106 chars, `Bully` 84, `Colossus` 80, `Unmovable` 78, `Clash`/`Headbutt` 75, `Warcry+`/`Blood for Blood` 74, `Infernal Blade`/`Reaper` 73, `Dual Wield+`/`Fire Breathing+`/`Midnight` 72) clip/scroll silently and risk colliding with the plaque tip.
  - **Title Ribbon:** `top: 5.4%` sits slightly high on `card_frame_power.webp` (ribbon sits ~`6.5%–13.2%`), and 15–17 char upgraded titles (`Perfected Strike+`, `Sword Boomerang+`, `Blood for Blood+`, `Reckless Charge+`) risk ellipsis truncation on compact/small cards.

---

## 8. Queued Sequential Phase 5 — Ironclad Card Polish & Unique Art (Flash Model)

Runs **after** Phase 3 Relics (`task-1159`) and Phase 4 Relics complete (sequentially, not in parallel):

1. **Implement Missing `ic_breakthrough`** (`ironclad.ts` + `ironclad_cards.test.ts`, do → Flash critic → do).
2. **Fix Card Text Layout & Overflow** (`CardView.tsx` + `styles.css`: align title ribbon on `power` frame, fit type+tag text inside the painted center plaque, lower `.illus-desc` top below the plaque tip & extend bottom to ~90.5%, and auto-scale font size for long descriptions so `scrollHeight <= clientHeight` on all 89 cards).
3. **Generate Unique Card Art for All 89 Ironclad Cards (Flash model):** Replace all duplicated/fallback art slots and cross-class bleeds with 1-to-1 bespoke dark-fantasy illustrations (`soulslay/src/public/art/card_ic_*.webp`) mapped explicitly in `CARD_ART_MAP` (`artMap.ts`), passing all 3 checks in Section 6.
