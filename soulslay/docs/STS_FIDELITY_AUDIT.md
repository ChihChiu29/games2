# Slay the Spire 1 & 2 Gameplay Fidelity Audit — Soulslay

**Audited Codebase:** `/home/chih/Workspace/git/games2/soulslay/src/`
**Core Files Inspected:** `src/data/classes.ts`, `src/data/relics.ts`, `src/engine/combat.ts`, `src/engine/cards.ts`, `src/engine/attributes.ts`, `src/engine/game.ts`, `src/engine/types.ts`, `src/data/cards.ts`, and all 7 files in `src/data/cards/`.

---

## 1. Executive Summary

| Metric | Count | % of Total |
|---|---:|---:|
| **Total Cards Audited** | **357** | **100.0%** |
| **`EXACT`** | **162** | **45.4%** |
| **`APPROXIMATED`** | **80** | **22.4%** |
| **`MISMATCH / BUG`** | **57** | **16.0%** |
| **`SOULSLAY ORIGINAL`** | **58** | **16.2%** |

### Breakdown by Class / Pool
| Pool | Total | `EXACT` | `APPROXIMATED` | `MISMATCH / BUG` | `SOULSLAY ORIGINAL` |
|---|---:|---:|---:|---:|---:|
| **Ironclad (`ironclad.ts`)** | 71 | 45 | 14 | 12 | 0 |
| **Silent (`silent.ts`)** | 58 | 31 | 17 | 10 | 0 |
| **Defect (`defect.ts`)** | 54 | 30 | 12 | 11 | 1 |
| **Watcher (`watcher.ts`)** | 51 | 23 | 13 | 15 | 0 |
| **Necrobinder (`necrobinder.ts`)** | 34 | 10 | 12 | 3 | 9 |
| **Regent (`regent.ts`)** | 30 | 3 | 8 | 1 | 18 |
| **Colorless / Special / Curses (`colorless.ts`)** | 29 | 20 | 4 | 5 | 0 |
| **Soulslay Prototype (`cards.ts`)** | 30 | 0 | 0 | 0 | 30 |
| **Total** | **357** | **162** | **80** | **57** | **58** |

> **Audit Note on Global Soulslay RPG Systems:** Soulslay layers Dark Souls-style RPG attributes (`Vitality`, `Endurance`, `Might`, `Arcana`, `Insight`, `Focus`, `Ward`, `Luck`) and mergeable Relic levels (Lv1–Lv5) onto StS 1+2 combat. Cards whose base cost, numbers, keywords, and upgrades match StS 1/2 are rated `EXACT` even though Soulslay's global attributes modify starting HP/Block/Strength/Arcana/Draw.

---

## 2. Character Core Setup & Mechanic Fidelity Table

| Class | Starting HP (Soulslay vs StS) | Starter Deck | Starter Relic (Lv1) | Signature Mechanics Status |
|---|---|---|---|---|
| **Ironclad** (StS 1 & 2) | **98 HP** (`baseHp: 68` + `VIT 5 × 6`) vs **80 HP** | 5× Strike, 4× Defend, 1× Bash (**EXACT**) | **Burning Blood** — Heal 6 HP at end of combat (**EXACT**) | **Exhaust triggers** (`Dark Embrace`, `Feel No Pain`) work via `onCardExhausted`. **Strength/self-HP scaling** works (`Heavy Blade` 3×/5×, `Limit Break`, `Demon Form`, `Bloodletting`, `Offering`). **Gaps:** No choose-to-exhaust UI (all exhaust effects are random); played Powers incorrectly enter `exhaustPile`; `Flex` Strength is permanent; `Flame Barrier` Thorns is permanent; `Plated Armor` never loses stacks on unblocked HP damage. |
| **Silent** (StS 1 & 2) | **76 HP** (`baseHp: 58` + `VIT 3 × 6`) vs **70 HP** | 5× Strike, 5× Defend, 1× Survivor, 1× Neutralize (**EXACT list**, but `Survivor` missing Discard 1) | **Ring of the Snake** — Draw +2 on Turn 1 (**EXACT**) | **Shivs** (`Shiv` 0-cost 4/6 dmg Exhaust + `Accuracy` scaling) work (**EXACT**). **Poison** ticks & decays by -1 (**EXACT**). **Corpse Explosion** detonates for `maxHp × stacks` on death (**EXACT** when killed by damage, bypassed if killed by direct Doom status). **Critical Gap:** **Discard mechanic completely missing** (no discard-choice UI, no `onCardDiscarded` hook; `Survivor`, `Acrobatics`, `Dagger Throw`, `Prepared`, `All-Out Attack`, `Storm of Steel`, `Sneaky Strike`, `Eviscerate` all lose discard behavior). |
| **Defect** (StS 1 & 2) | **80 HP** (`baseHp: 62` + `VIT 3 × 6`) vs **75 HP** | 4× Strike, 4× Defend, 1× Zap, 1× Dualcast (**EXACT**) | **Cracked Core** — Channel 1 Lightning at combat start (**EXACT**) | **3 Orb slots** (**EXACT**). **Passives:** Lightning `3+Focus` random enemy, Frost `2+Focus` Block, Dark `+6+Focus` charge, Plasma `+1 Energy` start of turn (**EXACT**). **Evoke (full & explicit):** Lightning `8+Focus`, Frost `5+Focus`, Dark deals accumulated `orb.value` to lowest-HP enemy, Plasma `+2 Energy` (**EXACT**). **Focus** scaling & clamping to ≥0 (**EXACT**). **Gaps:** `Biased Cognition` missing -1 Focus/turn; `Consume` missing -1 Orb slot; `Electrodynamics` doesn't make Lightning hit ALL; `Recursion` always channels Lightning instead of preserving evoked orb/Dark charge; `Chill+` Innate broken by engine bug. |
| **Watcher** (StS 1) | **78 HP** (`baseHp: 60` + `VIT 3 × 6`) vs **72 HP** | 4× Strike, 4× Defend, 1× Eruption, 1× Vigilance (**EXACT**) | **Pure Water** — Add 1 Miracle to hand at combat start (**EXACT**) | **Stances:** Wrath 2× dealt & taken, Calm +2 Energy on exit, Divinity 3× dealt + 3 Energy & exits end of turn (**EXACT**). **Mantra:** 10 → Divinity (**EXACT**). **Retain:** Works at end of turn (**EXACT**). **Rushdown & Deva Form:** Work (**EXACT**). **Critical Gaps:** **Scry completely missing** (no Scry effect or UI); `Blasphemy` missing "Die next turn"; `Fasting` missing -1 Energy/turn; `Flurry of Blows` doesn't return on stance change; `Talk to the Hand` triggers on *any* damage (including non-attacks & blocked hits); `Vault`, `Wish`, `Mental Fortress`, `Like Water`, `Devotion`, `Judgment` are heavily altered. |
| **Necrobinder** (StS 2) | **68 HP** (`baseHp: 56` + `VIT 2 × 6`) vs **66 HP** | 4× Strike, 4× Defend, 1× Bodyguard, 1× Unleash (**EXACT list**) | **Bound Phylactery** — Start combat with 6 `bone_armor` (**APPROXIMATED**) | **CRITICAL GAP — Osty Companion Missing:** Osty is **NOT** a summonable pet entity with its own HP pool that attacks independently when commanded (`Unleash`, `Bodyguard`, `Summon`). Instead, Osty is approximated as a flat persistent `bone_armor` damage-absorption shield. **Doom:** Executes when `Doom >= HP`, **MISMATCH:** triggers *immediately* mid-player-turn instead of at end of enemy turn (and bypasses `Corpse Explosion` when triggered via `apply_status`/`double_status`). **Soul** token (0-cost Draw 2/3, Exhaust) & Exhaust synergies work (**EXACT**). |
| **Regent** (StS 2) | **88 HP** (`baseHp: 64` + `VIT 4 × 6`) vs **75 HP** | 4× Strike, 4× Defend, 1× Falling Star, 1× Venerate (**EXACT list**) | **Divine Right** — Start combat with 3 Stars (**EXACT**) | **Stars:** `combat.stars` persists across turns (**EXACT**). **MAJOR GAP:** No `starCost` field on `CardDef`, so Star-cost cards like `Falling Star` (StS 2: 0 Energy, 2 Stars) cost Energy instead of Stars. **Forge & Sovereign Blade:** `forge_blade` increments `playerStatuses.forge` AND spawns a Retained `sovereign_blade` card into hand if none exists (**APPROXIMATED**: base damage is hardcoded `10 + forge` instead of pure Forged total, scales with Arcana, and silently fails to spawn if hand has 10 cards). |

---

## 3. Prioritized Engine Gaps to Fix

### P0 — Critical Gameplay & Class Identity Gaps
1. **Osty Companion Entity (Necrobinder — StS 2):** Replace the `bone_armor` approximation with a real `osty: { hp: number; maxHp: number }` companion on `CombatState`. Implement `summon_osty` (adds to Osty HP/Max HP), Osty intercepting unblocked enemy attacks (dying at 0 HP), and `osty_attack` (`Unleash` dealing Osty's current HP as damage).
2. **Card Selection Modal / Prompt System (Discard, Exhaust, Upgrade, Scry, Fetch):** Add interactive card-selection states to `CombatState` for:
   - **Discard N cards** (unblocks Silent's entire Discard archetype + `onCardDiscarded` trigger).
   - **Exhaust N cards** (fixes `True Grit+`, `Burning Pact`, `Second Wind`, `Sever Soul`).
   - **Scry N** (unblocks Watcher's Scry mechanic).
   - **Choose card from Draw / Discard / Hand** (fixes `Seek`, `Headbutt`, `Hologram`, `All for One`, `Armaments`, `Warcry`, `Wish`).
3. **Temporary Turn-End Status Expiration & Drawback Hooks:**
   - Add `strength_down_eot` (`Flex`), `enemy_strength_up_eot` (`Piercing Wail`, `Dark Shackles`), `flame_barrier` (1-turn Thorns), `rage` (1-turn Block on Attack), `no_draw` (`Battle Trance`), `bias` (-1 Focus/turn for `Biased Cognition`), `wraith_form_debuff` (-1 Dex/turn for `Wraith Form`), `blasphemer` (die next turn for `Blasphemy`), `energy_down` (`Fasting`), and `end_turn_now` (`Conclude`).
4. **Status & Curse Card Active Effects:** Implement end-of-turn / on-draw / on-card-play triggers for `Burn` (2 dmg EOT), `Void` (-1 Energy on draw), `Regret` (lose HP = hand size EOT), `Doubt` (1 Weak EOT), and `Pain` (lose 1 HP per card played).
5. **Regent `starCost` Support & Sovereign Blade Refinement:** Add `starCost?: number` to `CardDef` and `isCardPlayableInCombat` / `playCardInCombat` so `Falling Star` and other Regent cards spend Stars; spawn `Sovereign Blade` into discard if hand is full, and set base damage = Forged total.

### P1 — High-Impact Engine Bugs
6. **Upgraded `innate` Bug (`startCombat`):** `src/engine/combat.ts:849` checks `registry.cards[c.defId]?.innate` instead of `resolveCard(c, def).innate`. **Breaks `After Image+` and `Chill+`!**
7. **Powers Entering `exhaustPile` (`playCardInCombat`):** `src/engine/combat.ts:1032` pushes played Power cards into `combat.exhaustPile`, falsely inflating `damage_per_exhaust` (`Grave Echo`, `Soul Storm`). Powers should be discarded from combat into a separate `playedPowers` list or dropped.
8. **Doom Timing & Corpse Explosion Interaction:** Move Doom execution check to end of enemy turn (matching StS 2), or at minimum route Doom kills through a shared `onEnemyDied` helper so `Corpse Explosion` always fires.
9. **Thorns & `Bronze Scales` on Blocked Hits:** In `applyDamageToPlayer`, trigger Thorns and `take_damage_thorns` relics whenever an enemy attacks (`rawDamage > 0`), even if fully absorbed by Block.
10. **Plated Armor Decay:** Decrement `plated_armor` by 1 whenever the player takes unblocked HP damage from an enemy attack.
11. **Talk to the Hand Trigger Filter:** Restrict `talk_to_the_hand` to trigger only on **unblocked Attack damage** (not Poison, Thorns, Orbs, or Mark, and not when fully blocked by enemy Block).

### P2 — Medium-Impact Mechanics & Conditional Triggers
12. **Next-Turn Delayed Effects:** Add `nextTurnEnergy`, `nextTurnDraw`, `nextTurnBlock` to `CombatState` (fixes `Flying Knee`, `Outmaneuver`, `Charge Battery`, `Predator`, `Dodge and Roll`).
13. **Conditional Card Triggers:** Support `lastCardType`, `ifTargetHasStatus`, `ifEnemyAttacking`, `ifFatal`, `ifNoBlock`, `ifInStance`, `ifOnlyAttackInHand`, and `cardsPlayedThisTurn < N` (fixes `Dropkick`, `Spot Weakness`, `Follow-Up`, `Crush Joints`, `Sash Whip`, `Fear No Evil`, `Inner Peace`, `Sanctity`, `Go for the Eyes`, `FTL`, `Auto-Shields`, `Sunder`, `Feed`, `Hand of Greed`, `Halt`, `Signature Move`, `Escape Plan`).
14. **Per-Card Dynamic Combat Scaling:** Support per-instance cost/damage/block mutation in combat (fixes `Blood for Blood`, `Rampage`, `Glass Knife`, `Streamline`, `Steam Barrier`, `Sands of Time`, `Eviscerate`).
15. **Missing StS 1/2 Card-Specific Hooks:** `onStanceChanged` (`Flurry of Blows`, `Mental Fortress`), `onExhaust` per card (`Sentinel`), `onDraw` (`Endless Agony`, `Void`), `electrodynamics` (Lightning AoE), `buffer` (prevent HP loss), `retain_hand` (`Equilibrium`), `extra_turn` (`Vault`), `end_of_combat_heal` (`Self Repair`), `mantra_gained_this_combat` (`Brilliance`), `devotion` (+Mantra/turn), `like_water` (Calm EOT Block), `recursion` (re-channel exact orb with Dark value).

### P3 — Polish & Minor Discrepancies
16. **`Finisher` Off-by-One:** `Finisher` counts itself in `attacksPlayedThisTurn`, dealing 1 extra hit compared to StS 1.
17. **`Anger+` Copy Upgrade:** `add_card_to_discard` hardcodes `upgrades: 0`; `Anger+` should add an upgraded `Anger+`.
18. **`Blind+` / `Trip+` Target Type:** `CardUpgradeDelta` cannot override `target`, so `Blind+` and `Trip+` still require targeting a single enemy even though they apply to all enemies.
19. **Starting Max HP Alignment:** Every class starts 2–18 HP higher than StS 1/2 due to `baseHp + VIT×6`.

---

## 4. Complete Card-by-Card Audit

### 4.1 The Ironclad (`src/data/cards/ironclad.ts` — 71 Cards)

| ID | Name | Source & Intended StS 1+2 Behavior | Current Soulslay Implementation | Status |
|---|---|---|---|---|
| `ic_strike` | Strike | StS 1/2: 1E, Deal 6 (9) dmg. | 1E, Deal 6 (9) dmg. | `EXACT` |
| `ic_defend` | Defend | StS 1/2: 1E, Gain 5 (8) Block. | 1E, Gain 5 (8) Block. | `EXACT` |
| `ic_bash` | Bash | StS 1/2: 2E, Deal 8 (10) dmg, 2 (3) Vuln. | 2E, Deal 8 (10) dmg, 2 (3) Vuln. | `EXACT` |
| `ic_anger` | Anger | StS 1/2: 0E, Deal 6 (8) dmg, add copy (Anger+ if upgraded) to discard. | 0E, Deal 6 (8) dmg, adds unupgraded `ic_anger` to discard. | `APPROXIMATED` — Anger+ adds unupgraded copy. |
| `ic_armaments` | Armaments | StS 1/2: 1E, 5 Block, Upgrade 1 chosen (ALL) card in hand. | 1E, 5 Block, upgrades 1 *random* (ALL) card in hand. | `APPROXIMATED` — Random instead of player choice when unupgraded. |
| `ic_body_slam` | Body Slam | StS 1/2: 1E (0E), Deal dmg = current Block. | 1E (0E), Deal dmg = current Block. | `EXACT` |
| `ic_clash` | Clash | StS 1/2: 0E, Playable only if all cards in hand are Attacks. Deal 14 (18). | 0E, `requireAllAttacks`, Deal 14 (18). | `EXACT` |
| `ic_cleave` | Cleave | StS 1/2: 1E, Deal 8 (11) to ALL. | 1E, Deal 8 (11) to ALL. | `EXACT` |
| `ic_clothesline` | Clothesline | StS 1/2: 2E, Deal 12 (14), 2 (3) Weak. | 2E, Deal 12 (14), 2 (3) Weak. | `EXACT` |
| `ic_flex` | Flex | StS 1/2: 0E, Gain 2 (4) Str; lose 2 (4) Str at end of turn. | 0E, Gain 2 (4) **permanent** Str. | `MISMATCH / BUG` — Missing end-of-turn Strength loss! |
| `ic_havoc` | Havoc | StS 1/2: 1E (0E), Play top card of draw pile and Exhaust it. | 1E (0E), Draw 2 cards, Exhaust 1 random card in hand. | `MISMATCH / BUG` — Completely different effect (doesn't play top card). |
| `ic_headbutt` | Headbutt | StS 1/2: 1E, Deal 9 (12), put 1 chosen card from discard on top of draw. | 1E, Deal 9 (12), Draw 1 card. | `APPROXIMATED` — Draw 1 instead of discard-to-top-of-draw. |
| `ic_heavy_blade` | Heavy Blade | StS 1/2: 2E, Deal 14, Str ×3 (×5). | 2E, Deal 14, `strengthMult: 3 (5)`. | `EXACT` |
| `ic_iron_wave` | Iron Wave | StS 1/2: 1E, 5 (7) Block, Deal 5 (7). | 1E, Deal 5 (7), Gain 5 (7) Block. | `EXACT` |
| `ic_perfected_strike` | Perfected Strike | StS 1/2: 2E, Deal 6 + 2 (3) per "Strike" card in deck. | 2E, Deal 6 + 2 (3) per card with `strike` in ID. | `EXACT` |
| `ic_pommel_strike` | Pommel Strike | StS 1/2: 1E, Deal 9 (10), Draw 1 (2). | 1E, Deal 9 (10), Draw 1 (2). | `EXACT` |
| `ic_shrug_it_off` | Shrug It Off | StS 1/2: 1E, 8 (11) Block, Draw 1. | 1E, 8 (11) Block, Draw 1. | `EXACT` |
| `ic_sword_boomerang` | Sword Boomerang | StS 1/2: 1E, Deal 3 to random enemy 3 (4) times. | 1E, Deal 3 to random enemy 3 (4) times. | `EXACT` |
| `ic_thunderclap` | Thunderclap | StS 1/2: 1E, Deal 4 (7) & 1 Vuln to ALL. | 1E, Deal 4 (7) & 1 Vuln to ALL. | `EXACT` |
| `ic_true_grit` | True Grit | StS 1/2: 1E, 7 (9) Block, Exhaust 1 random (chosen) card. | 1E, 7 (9) Block, Exhaust 1 random (still random!) card. | `APPROXIMATED` — Upgrade still exhausts randomly instead of chosen. |
| `ic_twin_strike` | Twin Strike | StS 1/2: 1E, Deal 5 (7) twice. | 1E, Deal 5 (7) twice. | `EXACT` |
| `ic_warcry` | Warcry | StS 1/2: 0E, Draw 1 (2), put 1 card from hand on top of draw. Exhaust. | 0E, Draw 1 (2). Exhaust. | `APPROXIMATED` — Missing put-card-on-top-of-draw. |
| `ic_wild_strike` | Wild Strike | StS 1/2: 1E, Deal 12 (17), shuffle Wound into draw pile. | 1E, Deal 12 (17), shuffle Wound into draw pile. | `EXACT` |
| `ic_battle_trance` | Battle Trance | StS 1/2: 0E, Draw 3 (4). Cannot draw more cards this turn. | 0E, Draw 3 (4). No draw lock! | `MISMATCH / BUG` — Missing "Cannot draw additional cards this turn". |
| `ic_blood_for_blood` | Blood for Blood | StS 1/2: 4E (3E), costs 1 less per HP loss this combat. Deal 18 (22). | Static 3E (2E), Deal 18 (22). | `APPROXIMATED` — Missing dynamic cost reduction on HP loss. |
| `ic_bloodletting` | Bloodletting | StS 1/2: 0E, Lose 3 HP, Gain 2 (3) Energy. | 0E, Lose 3 HP, Gain 2 (3) Energy. | `EXACT` |
| `ic_burning_pact` | Burning Pact | StS 1/2: 1E, Exhaust 1 chosen card, Draw 2 (3). | 1E, Exhaust 1 *random* card, Draw 2 (3). | `APPROXIMATED` — Random exhaust instead of chosen. |
| `ic_carnage` | Carnage | StS 1/2: 2E, Ethereal, Deal 20 (28). | 2E, Ethereal, Deal 20 (28). | `EXACT` |
| `ic_combust` | Combust | StS 1/2: 1E Power, EOT lose 1 HP & deal 5 (7) to ALL. | 1E Power, Gain 2 (3) Str & 2 (3) Thorns. | `MISMATCH / BUG` — Completely different effect. |
| `ic_dark_embrace` | Dark Embrace | StS 1/2: 2E (1E) Power, Draw 1 whenever a card is Exhausted. | 2E (1E) Power, `dark_embrace: 1`. | `EXACT` |
| `ic_disarm` | Disarm | StS 1/2: 1E, Enemy loses 2 (3) Str. Exhaust. | 1E, Enemy loses 2 (3) Str. Exhaust. | `EXACT` |
| `ic_dropkick` | Dropkick | StS 1/2: 1E, Deal 5 (8). If target is Vulnerable, +1E & Draw 1. | 1E, Deal 5 (8), **unconditionally** +1E & Draw 1. | `MISMATCH / BUG` — Missing Vulnerable condition (infinite loop enabler!). |
| `ic_entrench` | Entrench | StS 1/2: 2E (1E), Double current Block. | 2E (1E), Double current Block. | `EXACT` |
| `ic_feel_no_pain` | Feel No Pain | StS 1/2: 1E Power, Gain 3 (4) Block whenever a card is Exhausted. | 1E Power, `feel_no_pain: 3 (4)`. | `EXACT` |
| `ic_flame_barrier` | Flame Barrier | StS 1/2: 2E, 12 (16) Block, deal 4 (6) back when attacked **this turn**. | 2E, 12 (16) Block, **permanent** 4 (6) Thorns. | `MISMATCH / BUG` — Thorns never expires! |
| `ic_ghostly_armor` | Ghostly Armor | StS 1/2: 1E, Ethereal, 10 (13) Block. | 1E, Ethereal, 10 (13) Block. | `EXACT` |
| `ic_hemokinesis` | Hemokinesis | StS 1/2: 1E, Lose 2 HP, Deal 15 (20). | 1E, Deal 15 (20), Lose 2 HP. | `EXACT` |
| `ic_inflame` | Inflame | StS 1/2: 1E Power, Gain 2 (3) Str. | 1E Power, Gain 2 (3) Str. | `EXACT` |
| `ic_intimidate` | Intimidate | StS 1/2: 0E, 1 (2) Weak to ALL. Exhaust. | 0E, 1 (2) Weak to ALL. Exhaust. | `EXACT` |
| `ic_metallicize` | Metallicize | StS 1/2: 1E Power, EOT gain 3 (4) Block. | 1E Power, `metallicize: 3 (4)`. | `EXACT` |
| `ic_power_through` | Power Through | StS 1/2: 1E, Add 2 Wounds to hand, 15 (20) Block. | 1E, 15 (20) Block, Add 2 Wounds to hand. | `EXACT` |
| `ic_pummel` | Pummel | StS 1/2: 1E, Deal 2 dmg 4 (5) times. Exhaust. | 1E, Deal 2 dmg 4 (5) times. Exhaust. | `EXACT` |
| `ic_rage` | Rage | StS 1/2: 0E, Gain 3 (5) Block per Attack played **this turn**. | 0E, 5 (8) Block + **permanent** 1 `after_image`. | `MISMATCH / BUG` — Permanent After Image + flat Block instead of 1-turn Attack Block. |
| `ic_rampage` | Rampage | StS 1/2: 1E, Deal 8; increase this card's dmg by 5 (8) each play. | 1E, Deal 8 (12), Gain 1 Str. | `APPROXIMATED` — Grants +1 Str instead of per-card damage scaling. |
| `ic_reckless_charge` | Reckless Charge | StS 1/2: 0E, Deal 7 (10), shuffle Dazed into draw. | 0E, Deal 7 (10), shuffle Dazed into draw. | `EXACT` |
| `ic_searing_blow` | Searing Blow | StS 1/2: 2E, Deal 12, unlimited quadratic upgrades (+4, +5, +6...). | 2E, Deal 12, capped at +5 linear upgrades (+6/upg). | `APPROXIMATED` — Capped at +5 & linear scaling. |
| `ic_second_wind` | Second Wind | StS 1/2: 1E, Exhaust ALL non-Attacks in hand; 5 (7) Block each. | 1E, 12 (16) Block, Exhaust 1 random card. | `MISMATCH / BUG` — Doesn't exhaust all non-Attacks or scale Block per card. |
| `ic_seeing_red` | Seeing Red | StS 1/2: 1E (0E), Gain 2E. Exhaust. | 1E (0E), Gain 2E. Exhaust. | `EXACT` |
| `ic_sentinel` | Sentinel | StS 1/2: 1E, 5 (8) Block; if Exhausted, gain 2 (3) Energy. | 1E, 5 (8) Block + 1E immediately on play. | `MISMATCH / BUG` — Missing on-Exhaust trigger; grants 1E on play instead. |
| `ic_sever_soul` | Sever Soul | StS 1/2: 2E, Exhaust ALL non-Attacks in hand. Deal 16 (22). | 2E, Deal 16 (22), Exhaust 1 random card. | `APPROXIMATED` — Exhausts 1 random card instead of all non-Attacks. |
| `ic_shockwave` | Shockwave | StS 1/2: 2E, 3 (5) Weak & Vuln to ALL. Exhaust. | 2E, 3 (5) Weak & Vuln to ALL. Exhaust. | `EXACT` |
| `ic_spot_weakness` | Spot Weakness | StS 1/2: 1E, If enemy intends to attack, gain 3 (4) Str. | 1E, Unconditionally gain 3 (4) Str. | `APPROXIMATED` — Missing enemy-attacking intent check. |
| `ic_uppercut` | Uppercut | StS 1/2: 2E, Deal 13, 1 (2) Weak & 1 (2) Vuln. | 2E, Deal 13, 1 (2) Weak & 1 (2) Vuln. | `EXACT` |
| `ic_whirlwind` | Whirlwind | StS 1/2: XE, Deal 5 (8) to ALL X times. | XE, Deal 5 (8) to ALL X times. | `EXACT` |
| `ic_double_tap` | Double Tap | StS 1/2: 1E, Next 1 (2) Attack(s) this turn played twice. | 1E, `double_tap: 1 (2)` (expires EOT). | `EXACT` |
| `ic_barricade` | Barricade | StS 1/2: 3E (2E) Power, Block not removed at start of turn. | 3E (2E) Power, `barricade: 1`. | `EXACT` |
| `ic_berserk` | Berserk | StS 1/2: 0E Power, Gain 2 (1) Vuln. Start of turn: +1 Energy. | 0E Power, Gain 2 (1) Vuln, +2 (3) Str, +1E (once). | `MISMATCH / BUG` — Grants Str + one-time Energy instead of +1 Energy/turn. |
| `ic_bludgeon` | Bludgeon | StS 1/2: 3E, Deal 32 (42). | 3E, Deal 32 (42). | `EXACT` |
| `ic_demon_form` | Demon Form | StS 1/2: 3E Power, Start of turn gain 2 (3) Str. | 3E Power, `ritual: 2 (3)` (start of turn +Str). | `EXACT` |
| `ic_feed` | Feed | StS 1/2: 1E, Deal 10 (12). If Fatal (non-minion), +3 (4) Max HP. Exhaust. | 1E, Deal 10 (12), **unconditionally** +3 (4) Max HP. Exhaust. | `MISMATCH / BUG` — Grants Max HP even if not Fatal! |
| `ic_fiend_fire` | Fiend Fire | StS 1/2: 2E, Exhaust hand; Deal 7 (10) per card. Exhaust. | 2E, `exhaust_hand_damage: 7 (10)`. Exhaust. | `EXACT` |
| `ic_immolate` | Immolate | StS 1/2: 2E, Deal 21 (28) to ALL. Add Burn to discard. | 2E, Deal 21 (28) to ALL. Add Burn to discard (note: Burn has no EOT dmg). | `EXACT` *(Burn bug tracked on `burn`)* |
| `ic_impervious` | Impervious | StS 1/2: 2E, 30 (40) Block. Exhaust. | 2E, 30 (40) Block. Exhaust. | `EXACT` |
| `ic_juggernaut` | Juggernaut | StS 1/2: 2E Power, On gain Block, deal 5 (7) to random enemy. | 2E Power, `juggernaut: 5 (7)`. | `EXACT` |
| `ic_limit_break` | Limit Break | StS 1/2: 1E, Double Str. Exhaust (no Exhaust on upgrade). | 1E, Double Str. Exhaust (no Exhaust on upgrade). | `EXACT` |
| `ic_offering` | Offering | StS 1/2: 0E, Lose 6 HP, +2E, Draw 3 (5). Exhaust. | 0E, Lose 6 HP, +2E, Draw 3 (5). Exhaust. | `EXACT` |
| `ic_reaper` | Reaper | StS 1/2: 2E, Deal 4 (5) to ALL, heal unblocked dmg. Exhaust. | 2E, Deal 4 (5) to ALL, `lifesteal`, Exhaust. | `EXACT` |
| `ic_molten_fist` | Molten Fist | StS 2: 1E, Deal 10 (14), Double enemy Vulnerable. | 1E, Deal 10 (14), Apply 1 Vulnerable. | `APPROXIMATED` — Applies 1 Vuln instead of doubling Vuln. |
| `ic_crimson_mantle` | Crimson Mantle | StS 2: 1E Power, Start of turn lose 1 HP & gain 8 (10) Block. | 1E Power, Gain 5 (7) Plated Armor & 2 (3) Regen. | `MISMATCH / BUG` — Different effect (+ Plated Armor never decays). |
| `ic_tear_asunder` | Tear Asunder | StS 2: 2E, Deal 5 (7) dmg per time you lost HP this combat (+1). | 2E, Deal 10 (14) ×2, Apply 4 Bleed. | `APPROXIMATED` — Fixed 2 hits + Bleed instead of HP-loss hit scaling. |
| `ic_stone_armor` | Stone Armor | StS 2: 1E Power, Gain 4 (6) Plating. | 1E Skill, 6 (9) Block + 2 Plated Armor. | `APPROXIMATED` — Skill with Block + Plated Armor instead of Power. |

---

### 4.2 The Silent (`src/data/cards/silent.ts` — 58 Cards)

| ID | Name | Source & Intended StS 1+2 Behavior | Current Soulslay Implementation | Status |
|---|---|---|---|---|
| `si_strike` | Strike | StS 1/2: 1E, Deal 6 (9). | 1E, Deal 6 (9). | `EXACT` |
| `si_defend` | Defend | StS 1/2: 1E, 5 (8) Block. | 1E, 5 (8) Block. | `EXACT` |
| `si_survivor` | Survivor | StS 1/2: 1E, 8 (11) Block, **Discard 1 card**. | 1E, 8 (11) Block. No discard. | `APPROXIMATED` — Missing Discard 1 card. |
| `si_neutralize` | Neutralize | StS 1/2: 0E, Deal 3 (4), 1 (2) Weak. | 0E, Deal 3 (4), 1 (2) Weak. | `EXACT` |
| `si_acrobatics` | Acrobatics | StS 1/2: 1E, Draw 3 (4), **Discard 1 card**. | 1E, Draw 3 (4). No discard. | `APPROXIMATED` — Missing Discard 1 card. |
| `si_backflip` | Backflip | StS 1/2: 1E, 5 (8) Block, Draw 2. | 1E, 5 (8) Block, Draw 2. | `EXACT` |
| `si_bane` | Bane | StS 1/2: 1E, Deal 7 (10); if Poisoned, deal 7 (10) again. | 1E, Deal 7 (10) + 1× Poison stacks. | `APPROXIMATED` — Linear Poison scaling instead of 2nd hit. |
| `si_blade_dance` | Blade Dance | StS 1/2: 1E, Add 3 (4) Shivs to hand. | 1E, Add 3 (4) Shivs to hand. | `EXACT` |
| `si_cloak_and_dagger` | Cloak and Dagger | StS 1/2: 1E, 6 Block, Add 1 (2) Shivs to hand. | 1E, 6 Block, Add 1 (2) Shivs to hand. | `EXACT` |
| `si_dagger_spray` | Dagger Spray | StS 1/2: 1E, Deal 4 (6) ×2 to ALL. | 1E, Deal 4 (6) ×2 to ALL. | `EXACT` |
| `si_dagger_throw` | Dagger Throw | StS 1/2: 1E, Deal 9 (12), Draw 1, **Discard 1**. | 1E, Deal 9 (12), Draw 1. No discard. | `APPROXIMATED` — Missing Discard 1. |
| `si_deadly_poison` | Deadly Poison | StS 1/2: 1E, Apply 5 (7) Poison. | 1E, Apply 5 (7) Poison. | `EXACT` |
| `si_deflect` | Deflect | StS 1/2: 0E, 4 (7) Block. | 0E, 4 (7) Block. | `EXACT` |
| `si_dodge_and_roll` | Dodge and Roll | StS 1/2: 1E, 4 (6) Block this turn & 4 (6) Block **next turn**. | 1E, 8 (12) Block + 1 Blur. | `APPROXIMATED` — Combined Block + Blur instead of split next-turn Block. |
| `si_flying_knee` | Flying Knee | StS 1/2: 1E, Deal 8 (11), +1 Energy **next turn**. | 1E, Deal 8 (11), +1 Energy **immediately**. | `APPROXIMATED` — Immediate Energy (net 0E) instead of next turn. |
| `si_outmaneuver` | Outmaneuver | StS 1/2: 1E, +2 (3) Energy **next turn**. | 1E, +2 (3) Energy **immediately**. | `MISMATCH / BUG` — Immediate +2/+3 Energy makes it a repeatable 0-cost Energy generator! |
| `si_piercing_wail` | Piercing Wail | StS 1/2: 1E, ALL enemies lose 6 (8) Str **for 1 turn**. Exhaust. | 1E, ALL enemies lose 3 (4) Str **permanently**. Exhaust. | `MISMATCH / BUG` — Permanent Strength debuff instead of 1-turn -6/-8. |
| `si_poisoned_stab` | Poisoned Stab | StS 1/2: 1E, Deal 6 (8), 3 (4) Poison. | 1E, Deal 6 (8), 3 (4) Poison. | `EXACT` |
| `si_prepared` | Prepared | StS 1/2: 0E, Draw 1 (2), **Discard 1 (2)**. | 0E, Draw 1 (2). No discard. | `APPROXIMATED` — Missing Discard 1 (2). |
| `si_quick_slash` | Quick Slash | StS 1/2: 1E, Deal 8 (12), Draw 1. | 1E, Deal 8 (12), Draw 1. | `EXACT` |
| `si_slice` | Slice | StS 1/2: 0E, Deal 6 (9). | 0E, Deal 6 (9). | `EXACT` |
| `si_sneaky_strike` | Sneaky Strike | StS 1/2: 2E, Deal 12 (16); if discarded this turn, +2 Energy. | 2E, Deal 12 (16), unconditionally +1 Energy. | `APPROXIMATED` — Unconditional +1E instead of discard-gated +2E. |
| `si_sucker_punch` | Sucker Punch | StS 1/2: 1E, Deal 7 (9), 1 (2) Weak. | 1E, Deal 7 (9), 1 (2) Weak. | `EXACT` |
| `si_accuracy` | Accuracy | StS 1/2: 1E Power, Shivs deal +4 (6) dmg. | 1E Power, `accuracy: 4 (6)`. | `EXACT` |
| `si_all_out_attack` | All-Out Attack | StS 1/2: 1E, Deal 10 (14) to ALL, **Discard 1 random card**. | 1E, Deal 10 (14) to ALL. No discard. | `APPROXIMATED` — Missing random Discard. |
| `si_backstab` | Backstab | StS 1/2: 0E, Innate, Deal 11 (15). Exhaust. | 0E, Innate, Deal 11 (15). Exhaust. | `EXACT` |
| `si_blur` | Blur | StS 1/2: 1E, 5 (8) Block, Block not removed next turn. | 1E, 5 (8) Block, `blur: 1`. | `EXACT` |
| `si_bouncing_flask` | Bouncing Flask | StS 1/2: 2E, Apply 3 Poison to random enemy 3 (4) times. | 2E, Apply 4 (6) Poison to ALL enemies. | `APPROXIMATED` — Flat AoE Poison instead of 3×/4× random bounces (much weaker vs single boss). |
| `si_calculated_gamble` | Calculated Gamble | StS 1/2: 0E, Discard hand, draw that many. Exhaust (no Exhaust+). | 0E, `discard_hand_draw`. Exhaust (no Exhaust+). | `EXACT` |
| `si_caltrops` | Caltrops | StS 1/2: 1E Power, Gain 3 (5) Thorns. | 1E Power, `thorns: 3 (5)`. | `EXACT` *(Engine Thorns bug tracked in P1)* |
| `si_catalyst` | Catalyst | StS 1/2: 1E, Double (**Triple**+) enemy Poison. Exhaust. | 1E, Double (Double + 4 flat) enemy Poison. Exhaust. | `APPROXIMATED` — Upgrade adds +4 instead of tripling. |
| `si_choke` | Choke | StS 1/2: 2E, Deal 12, target loses 3 (5) HP per card played this turn. | 2E, Deal 12 (16), Apply 4 Bleed. | `MISMATCH / BUG` — Bleed instead of per-card-played HP loss. |
| `si_crippling_cloud` | Crippling Cloud | StS 1/2: 2E, 4 (7) Poison & 2 Weak to ALL. Exhaust. | 2E, 4 (7) Poison & 2 Weak to ALL. Exhaust. | `EXACT` |
| `si_dash` | Dash | StS 1/2: 2E, 10 (13) Block, Deal 10 (13). | 2E, Deal 10 (13), 10 (13) Block. | `EXACT` |
| `si_endless_agony` | Endless Agony | StS 1/2: 0E, Deal 4 (6), Exhaust. When drawn, add copy to hand. | 0E, Deal 4 (6), add Shiv to hand, Exhaust. | `APPROXIMATED` — Adds Shiv on play instead of self-duplicating on draw. |
| `si_escape_plan` | Escape Plan | StS 1/2: 0E, Draw 1; if Skill, gain 3 (5) Block. | 0E, Unconditionally 3 (5) Block & Draw 1. | `APPROXIMATED` — Missing Skill-drawn condition. |
| `si_eviscerate` | Eviscerate | StS 1/2: 3E, costs 1 less per card discarded this turn. Deal 7 (9) ×3. | Static 2E, Deal 7 (9) ×3. | `APPROXIMATED` — Static 2E instead of discard-reduced 3E. |
| `si_finisher` | Finisher | StS 1/2: 1E, Deal 6 (8) per Attack played **before** this turn. | 1E, Deal 6 (8) per Attack played (**includes Finisher itself**). | `MISMATCH / BUG` — Off-by-one: counts itself for +1 extra hit! |
| `si_footwork` | Footwork | StS 1/2: 1E Power, Gain 2 (3) Dex. | 1E Power, Gain 2 (3) Dex. | `EXACT` |
| `si_leg_sweep` | Leg Sweep | StS 1/2: 2E, 2 (3) Weak to **single target**, 11 (14) Block. | 2E, 2 (3) Weak to **ALL enemies**, 11 (14) Block. | `APPROXIMATED` — AoE Weak instead of single-target Weak. |
| `si_noxious_fumes` | Noxious Fumes | StS 1/2: 1E Power, Start of turn apply 2 (3) Poison to ALL. | 1E Power, `noxious: 2 (3)`. | `EXACT` |
| `si_predator` | Predator | StS 1/2: 2E, Deal 15 (20), Draw 2 **next turn**. | 2E, Deal 15 (20), Draw 2 **immediately**. | `APPROXIMATED` — Immediate draw instead of next turn. |
| `si_riddle_with_holes` | Riddle with Holes | StS 1/2: 2E, Deal 3 (4) ×5. | 2E, Deal 3 (4) ×5. | `EXACT` |
| `si_skewer` | Skewer | StS 1/2: XE, Deal 7 (10) X times. | XE, Deal 7 (10) X times. | `EXACT` |
| `si_terror` | Terror | StS 1/2: 1E (0E), 99 Vuln. Exhaust. | 1E (0E), 99 Vuln. Exhaust. | `EXACT` |
| `si_adrenaline` | Adrenaline | StS 1/2: 0E, +1 (2) Energy, Draw 2. Exhaust. | 0E, +1 (2) Energy, Draw 2. Exhaust. | `EXACT` |
| `si_after_image` | After Image | StS 1/2: 1E Power (Innate+), +1 Block per card played. | 1E Power (Innate+), `after_image: 1`. | `MISMATCH / BUG` — `After Image+` Innate broken by `startCombat` bug! |
| `si_corpse_explosion` | Corpse Explosion | StS 1/2: 2E, 6 (9) Poison; on death deal Max HP to ALL. | 2E, 6 (9) Poison + `corpse_explosion: 1`. | `EXACT` |
| `si_burst` | Burst | StS 1/2: 1E, Next 1 (2) Skill(s) this turn played twice. | 1E, `burst: 1 (2)` (expires EOT). | `EXACT` |
| `si_die_die_die` | Die Die Die | StS 1/2: 1E, Deal 13 (17) to ALL. Exhaust. | 1E, Deal 13 (17) to ALL. Exhaust. | `EXACT` |
| `si_glass_knife` | Glass Knife | StS 1/2: 1E, Deal 8 (12) ×2; -2 dmg each play this combat. | 1E, Deal 8 (12) ×2 (no decay). | `MISMATCH / BUG` — Missing -2 damage decay per play. |
| `si_grand_finale` | Grand Finale | StS 1/2: 0E, Only if draw pile empty. Deal 50 (60) to ALL. | 0E, `requireEmptyDraw`, Deal 50 (60) to ALL. | `EXACT` |
| `si_malaise` | Malaise | StS 1/2: XE, Enemy loses X (X+1) Str & gains X (X+1) Weak. Exhaust. | XE, `-X (-X-1)` Str & `X (X+1)` Weak. Exhaust. | `EXACT` |
| `si_storm_of_steel` | Storm of Steel | StS 1/2: 1E, Discard hand; add 1 Shiv (Shiv+) per card discarded. | 1E, Add 4 Shivs (4 Shiv+) without discarding. | `MISMATCH / BUG` — Doesn't discard hand or scale with hand size. |
| `si_wraith_form` | Wraith Form | StS 1/2: 3E Power, 2 (3) Intangible; **lose 1 Dex each turn**. | 3E Power, 2 (3) Intangible. No Dex loss! | `MISMATCH / BUG` — Missing -1 Dexterity per turn drawback! |
| `si_fan_of_knives` | Fan of Knives | StS 2: 2E Power, Shivs hit ALL enemies; add 4 (5) Shivs to hand. | 1E Attack, Deal 5 (7) to ALL, add 2 Shivs. | `MISMATCH / BUG` — Completely different type & effect. |
| `si_snakebite` | Snakebite | StS 2: 2E Skill, Retain, Apply 7 (10) Poison. | 1E Attack, Deal 5 (8), Apply 4 Poison. | `APPROXIMATED` — Adapted to 1E Attack + Poison. |
| `si_shadowmeld` | Shadowmeld | StS 2: 1E Skill, Double your Block. | 1E Skill, 14 (20) Block + 1 Dexterity. | `MISMATCH / BUG` — Completely different effect (flat Block + Dex). |

---

### 4.3 The Defect (`src/data/cards/defect.ts` — 54 Cards)

| ID | Name | Source & Intended StS 1+2 Behavior | Current Soulslay Implementation | Status |
|---|---|---|---|---|
| `df_strike` | Strike | StS 1/2: 1E, Deal 6 (9). | 1E, Deal 6 (9). | `EXACT` |
| `df_defend` | Defend | StS 1/2: 1E, 5 (8) Block. | 1E, 5 (8) Block. | `EXACT` |
| `df_zap` | Zap | StS 1/2: 1E (0E), Channel 1 Lightning. | 1E (0E), Channel 1 Lightning. | `EXACT` |
| `df_dualcast` | Dualcast | StS 1/2: 1E (0E), Evoke next Orb twice. | 1E (0E), `evoke_orb(keep:true)` + `evoke_orb`. | `EXACT` |
| `df_ball_lightning` | Ball Lightning | StS 1/2: 1E, Deal 7 (10), Channel 1 Lightning. | 1E, Deal 7 (10), Channel 1 Lightning. | `EXACT` |
| `df_barrage` | Barrage | StS 1/2: 1E, Deal 4 (6) per Channeled Orb. | 1E, `damage_per_orb: 4 (6)`. | `EXACT` |
| `df_beam_cell` | Beam Cell | StS 1/2: 0E, Deal 3 (4), 1 (2) Vuln. | 0E, Deal 3 (4), 1 (2) Vuln. | `EXACT` |
| `df_charge_battery` | Charge Battery | StS 1/2: 1E, 7 (10) Block, +1 Energy **next turn**. | 1E, 7 (10) Block, +1 Energy **immediately**. | `APPROXIMATED` — Immediate Energy (net 0E) instead of next turn. |
| `df_claw` | Claw | StS 1/2: 0E, Deal 3 (5), +2 to all Claws this combat. | 0E, `damage_claw(3/5, +2)`. | `EXACT` |
| `df_cold_snap` | Cold Snap | StS 1/2: 1E, Deal 6 (9), Channel 1 Frost. | 1E, Deal 6 (9), Channel 1 Frost. | `EXACT` |
| `df_compile_driver` | Compile Driver | StS 1/2: 1E, Deal 7 (10), Draw 1 per unique Orb type. | 1E, Deal 7 (10), flat Draw 2. | `APPROXIMATED` — Flat Draw 2 instead of unique Orb count. |
| `df_coolheaded` | Coolheaded | StS 1/2: 1E, Channel 1 Frost, Draw 1 (2). | 1E, Channel 1 Frost, Draw 1 (2). | `EXACT` |
| `df_go_for_the_eyes` | Go for the Eyes | StS 1/2: 0E, Deal 3 (4); if enemy intends to attack, 1 (2) Weak. | 0E, Deal 3 (4), unconditionally 1 (2) Weak. | `APPROXIMATED` — Missing enemy-attacking condition. |
| `df_hologram` | Hologram | StS 1/2: 1E, 3 (5) Block, return 1 chosen card from discard to hand. Exhaust (no Exhaust+). | 1E, 3 (5) Block, Draw 1 (no Exhaust). | `MISMATCH / BUG` — Draw 1 instead of discard-pile fetch; missing base Exhaust. |
| `df_leap` | Leap | StS 1/2: 1E, 9 (12) Block. | 1E, 9 (12) Block. | `EXACT` |
| `df_recursion` | Recursion | StS 1/2: 1E (0E), Evoke next Orb & Channel the **same** Orb (preserving Dark charge). | 1E (0E), Evoke next Orb & Channel **Lightning**. | `MISMATCH / BUG` — Always channels Lightning; breaks Dark orb recursion! |
| `df_steam_barrier` | Steam Barrier | StS 1/2: 0E, 6 (8) Block; -1 Block each play this combat. | 0E, Static 6 (8) Block (no decay). | `MISMATCH / BUG` — Missing -1 Block decay per play. |
| `df_streamline` | Streamline | StS 1/2: 2E, Deal 15 (20); reduce cost by 1 this combat. | Static 2E, Deal 15 (20). | `APPROXIMATED` — Missing cost reduction per play. |
| `df_sweeping_beam` | Sweeping Beam | StS 1/2: 1E, Deal 6 (9) to ALL, Draw 1. | 1E, Deal 6 (9) to ALL, Draw 1. | `EXACT` |
| `df_turbo` | TURBO | StS 1/2: 0E, +2 (3) Energy, Add Void to discard. | 0E, +2 (3) Energy, Add `void_status` to discard. | `EXACT` *(Void bug tracked on `void_status`)* |
| `df_auto_shields` | Auto-Shields | StS 1/2: 1E, If you have 0 Block, gain 11 (15) Block. | 1E, Unconditionally gain 11 (15) Block. | `APPROXIMATED` — Missing 0-Block condition. |
| `df_blizzard` | Blizzard | StS 1/2: 1E, Deal 2 (3) to ALL per Frost Channeled this combat. | 1E, `damage_per_frost_channeled: 2 (3)`. | `EXACT` |
| `df_boot_sequence` | Boot Sequence | StS 1/2: 0E, Innate, 10 (13) Block. Exhaust. | 0E, Innate, 10 (13) Block. Exhaust. | `EXACT` |
| `df_capacitor` | Capacitor | StS 1/2: 1E Power, +2 (3) Orb slots. | 1E Power, +2 (3) Orb slots. | `EXACT` |
| `df_chaos` | Chaos | StS 1/2: 1E, Channel 1 (2) random Orb(s). | 1E, Channel Lightning+Frost (+Dark when upgraded). | `APPROXIMATED` — Fixed 2 (3) orbs instead of 1 (2) random orbs. |
| `df_chill` | Chill | StS 1/2: 0E (Innate+), Channel 1 Frost per enemy. Exhaust. | 0E (Innate+), Channel flat 2 Frost. Exhaust. | `MISMATCH / BUG` — Flat 2 Frost AND `Chill+` Innate broken by `startCombat` bug! |
| `df_consume` | Consume | StS 1/2: 2E, +2 (3) Focus, **Lose 1 Orb slot**. | 2E, +2 (3) Focus. No Orb slot loss! | `MISMATCH / BUG` — Missing -1 Orb slot drawback! |
| `df_darkness` | Darkness | StS 1/2: 1E, Channel 1 Dark (trigger passive of all Dark+). | 1E, Channel 1 (2) Dark. | `APPROXIMATED` — Upgrade channels 2 Dark instead of triggering Dark passives. |
| `df_defragment` | Defragment | StS 1/2: 1E Power, +1 (2) Focus. | 1E Power, `focus_orb: 1 (2)`. | `EXACT` |
| `df_doom_and_gloom` | Doom and Gloom | StS 1/2: 2E, Deal 10 (14) to ALL, Channel 1 Dark. | 2E, Deal 10 (14) to ALL, Channel 1 Dark. | `EXACT` |
| `df_equilibrium` | Equilibrium | StS 1/2: 2E, 13 (16) Block, **Retain your hand** this turn. | 2E, 13 (16) Block, `blur: 1` (Retain Block). | `MISMATCH / BUG` — Retains Block instead of retaining hand! |
| `df_ftl` | FTL | StS 1/2: 0E, Deal 5 (6); if <3 (4) cards played this turn, Draw 1. | 0E, Deal 5 (6), unconditionally Draw 1. | `APPROXIMATED` — Missing cards-played cap condition. |
| `df_fusion` | Fusion | StS 1/2: 2E (1E), Channel 1 Plasma. | 2E (1E), Channel 1 Plasma. | `EXACT` |
| `df_glacier` | Glacier | StS 1/2: 2E, 7 (10) Block, Channel 2 Frost. | 2E, 7 (10) Block, Channel 2 Frost. | `EXACT` |
| `df_overclock` | Overclock | StS 1/2: 0E, Draw 2 (3), Add Burn to discard. | 0E, Draw 2 (3), Add Burn to discard. | `EXACT` *(Burn bug tracked on `burn`)* |
| `df_rip_and_tear` | Rip and Tear | StS 1/2: 1E, Deal 7 (9) to random enemy ×2. | 1E, Deal 7 (9) to random enemy ×2. | `EXACT` |
| `df_self_repair` | Self Repair | StS 1/2: 1E Power, Heal 7 (10) HP **at end of combat**. | 1E Power, Heal 7 (10) HP **immediately**. | `APPROXIMATED` — Immediate heal instead of end-of-combat heal. |
| `df_skim` | Skim | StS 1/2: 1E, Draw 3 (4). | 1E, Draw 3 (4). | `EXACT` |
| `df_sunder` | Sunder | StS 1/2: 3E, Deal 24 (32); if enemy dies, +3 Energy. | 3E, Deal 24 (32), unconditionally +2 Energy. | `APPROXIMATED` — Unconditional +2E instead of kill-gated +3E. |
| `df_tempest` | Tempest | StS 1/2: XE, Channel X (X+1) Lightning. Exhaust. | XE, Channel X (X+1) Lightning. Exhaust. | `EXACT` |
| `df_reinforced_body` | Reinforced Body | StS 1/2: XE, Gain 7 (9) Block X times. | XE, Gain 7 (9) Block X times. | `EXACT` |
| `df_all_for_one` | All for One | StS 1/2: 2E, Deal 10 (14), put ALL 0-cost cards from discard into hand. | 2E, Deal 10 (14), Draw 2 cards. | `MISMATCH / BUG` — Draw 2 instead of returning all 0-cost cards from discard. |
| `df_biased_cognition` | Biased Cognition | StS 1/2: 1E Power, +4 (5) Focus; **lose 1 Focus each turn**. | 1E Power, +4 (5) Focus. No Focus decay! | `MISMATCH / BUG` — Missing -1 Focus per turn drawback! |
| `df_buffer` | Buffer | StS 1/2: 2E Power, Prevent next 1 (2) HP loss(es). | 2E Power, 1 (2) Intangible + 8 Block. | `MISMATCH / BUG` — Grants Intangible + Block instead of Buffer stacks. |
| `df_core_surge` | Core Surge | StS 1/2: 1E, Deal 11 (15), 1 Artifact. Exhaust. | 1E, Deal 11 (15), 1 Artifact. Exhaust. | `EXACT` |
| `df_electrodynamics` | Electrodynamics | StS 1/2: 2E Power, **Lightning hits ALL enemies**. Channel 2 (3) Lightning. | 2E Power, Channel 2 (3) Lightning + 1 Focus. | `MISMATCH / BUG` — Missing Lightning AoE passive/evoke effect! |
| `df_hyperbeam` | Hyperbeam | StS 1/2: 2E, Deal 26 (34) to ALL, Lose 3 Focus. | 2E, Deal 26 (34) to ALL, Lose 3 Focus. | `EXACT` |
| `df_meteor_strike` | Meteor Strike | StS 1/2: **5E**, Deal 24 (30), Channel 3 Plasma. | **4E**, Deal 24 (30), Channel 3 Plasma. | `APPROXIMATED` — Cost reduced from 5E to 4E. |
| `df_rainbow` | Rainbow | StS 1/2: 2E, Channel Lightning, Frost, Dark. Exhaust (no Exhaust+). | 2E, Channel Lightning, Frost, Dark. Exhaust (no Exhaust+). | `EXACT` |
| `df_seek` | Seek | StS 1/2: 0E, Choose 1 (2) cards from draw pile to hand. Exhaust. | 0E, Draw 2 (3) cards. Exhaust. | `APPROXIMATED` — Blind draw instead of tutor/search draw pile. |
| `df_echo_form` | Echo Form | StS 1/2: 3E Power, Ethereal (no Ethereal+), 1st card/turn played twice. | 3E Power, Ethereal (no Ethereal+), `echo_form: 1`. | `EXACT` |
| `df_thunder_strike` | Thunder Strike | StS 1/2: 3E, Deal 7 (9) to random enemy per Lightning Channeled. | 3E, `damage_per_lightning_channeled: 7 (9)`. | `EXACT` |
| `df_tesla_coil` | Tesla Coil | StS 2: 0E, Deal 3 (6) & Trigger Lightning on enemy. | 2E (1E) Power, +1 Orb slot, Channel 2 Lightning. | `MISMATCH / BUG` — Completely different cost, type, and effect. |
| `df_cryo_lock` | Cryo Lock | Soulslay Original | 1E, 9 (13) Block, Channel 1 Frost. | `SOULSLAY ORIGINAL` |

---

### 4.4 The Watcher (`src/data/cards/watcher.ts` — 51 Cards)

| ID | Name | Source & Intended StS 1+2 Behavior | Current Soulslay Implementation | Status |
|---|---|---|---|---|
| `wa_strike` | Strike | StS 1: 1E, Deal 6 (9). | 1E, Deal 6 (9). | `EXACT` |
| `wa_defend` | Defend | StS 1: 1E, 5 (8) Block. | 1E, 5 (8) Block. | `EXACT` |
| `wa_eruption` | Eruption | StS 1: 2E (1E), Deal 9, Enter Wrath. | 2E (1E), Deal 9, Enter Wrath. | `EXACT` |
| `wa_vigilance` | Vigilance | StS 1: 2E, 8 (12) Block, Enter Calm. | 2E, 8 (12) Block, Enter Calm. | `EXACT` |
| `wa_bowling_bash` | Bowling Bash | StS 1: 1E, Deal 7 (10) per enemy in combat. | 1E, Deal 7 (10) flat ×2. | `APPROXIMATED` — Fixed 2 hits instead of enemy count. |
| `wa_consecrate` | Consecrate | StS 1: 0E, Deal 5 (8) to ALL. | 0E, Deal 5 (8) to ALL. | `EXACT` |
| `wa_crescendo` | Crescendo | StS 1: 1E (0E), Retain, Enter Wrath. Exhaust. | 1E (0E), Retain, Enter Wrath. Exhaust. | `EXACT` |
| `wa_crush_joints` | Crush Joints | StS 1: 1E, Deal 8 (10); if last card was Skill, 1 (2) Vuln. | 1E, Deal 8 (10), unconditionally 1 (2) Vuln. | `APPROXIMATED` — Missing last-card-Skill condition. |
| `wa_cut_through_fate` | Cut Through Fate | StS 1: 1E, Deal 7 (9), **Scry 2 (3)**, Draw 1. | 1E, Deal 7 (9), Draw 1. No Scry. | `APPROXIMATED` — Missing Scry 2 (3). |
| `wa_empty_body` | Empty Body | StS 1: 1E, 7 (10) Block, Exit Stance. | 1E, 7 (10) Block, Exit Stance. | `EXACT` |
| `wa_empty_fist` | Empty Fist | StS 1: 1E, Deal 9 (14), Exit Stance. | 1E, Deal 9 (14), Exit Stance. | `EXACT` |
| `wa_evaluate` | Evaluate | StS 1: 1E, 6 (10) Block, shuffle Insight into draw. | 1E, 6 (10) Block, shuffle Insight into draw. | `EXACT` |
| `wa_flurry_of_blows` | Flurry of Blows | StS 1: 0E, Deal 4 (6). **Returns from discard on Stance change.** | 0E, Deal 4 (6). Never returns from discard! | `MISMATCH / BUG` — Missing signature stance-change recursion! |
| `wa_flying_sleeves` | Flying Sleeves | StS 1: 1E, Retain, Deal 4 (6) ×2. | 1E, Retain, Deal 4 (6) ×2. | `EXACT` |
| `wa_follow_up` | Follow-Up | StS 1: 1E, Deal 7 (11); if last card was Attack, +1 Energy. | 1E, Deal 7 (11), unconditionally +1 Energy. | `APPROXIMATED` — Missing last-card-Attack condition. |
| `wa_halt` | Halt | StS 1: 0E, 3 (4) Block; if in Wrath, +9 (14) Block. | 0E, Flat 5 (9) Block. | `MISMATCH / BUG` — Missing Wrath bonus Block. |
| `wa_just_lucky` | Just Lucky | StS 1: 0E, **Scry 1 (2)**, 2 (3) Block, Deal 3 (4). | 0E, 2 (3) Block, Deal 3 (4). No Scry. | `APPROXIMATED` — Missing Scry 1 (2). |
| `wa_pressure_points` | Pressure Points | StS 1: 1E, Apply 8 (11) Mark; ALL enemies lose HP = Mark. | 1E, Apply 8 (11) Mark; `damage_per_mark` (ignores Block). | `EXACT` |
| `wa_prostrate` | Prostrate | StS 1: 0E, 2 (3) Mantra, 4 Block. | 0E, 2 (3) Mantra, 4 Block. | `EXACT` |
| `wa_protect` | Protect | StS 1: 2E, Retain, 12 (16) Block. | 2E, Retain, 12 (16) Block. | `EXACT` |
| `wa_sash_whip` | Sash Whip | StS 1: 1E, Deal 8 (10); if last card was Attack, 1 (2) Weak. | 1E, Deal 8 (10), unconditionally 1 (2) Weak. | `APPROXIMATED` — Missing last-card-Attack condition. |
| `wa_tranquility` | Tranquility | StS 1: 1E (0E), Retain, Enter Calm. Exhaust. | 1E (0E), Retain, Enter Calm. Exhaust. | `EXACT` |
| `wa_carve_reality` | Carve Reality | StS 1: 1E, Deal 6 (10), add Smite to hand. | 1E, Deal 6 (10), add Smite to hand. | `EXACT` |
| `wa_conclude` | Conclude | StS 1: 1E, Deal 12 (16) to ALL. **End your turn.** | 1E, Deal 12 (16) to ALL. Does NOT end turn! | `MISMATCH / BUG` — Missing "End your turn" restriction! |
| `wa_deceive_reality` | Deceive Reality | StS 1: 1E, 4 (7) Block, add Safety to hand. | 1E, 4 (7) Block, add Safety to hand. | `EXACT` |
| `wa_empty_mind` | Empty Mind | StS 1: 1E, Exit Stance, Draw 2 (3). | 1E, Exit Stance, Draw 2 (3). | `EXACT` |
| `wa_fasting` | Fasting | StS 1: 2E Power, +3 (4) Str & Dex; **-1 Energy at start of turn**. | 2E Power, +3 (4) Str & Dex. No Energy penalty! | `MISMATCH / BUG` — Missing -1 Energy/turn drawback! |
| `wa_fear_no_evil` | Fear No Evil | StS 1: 1E, Deal 8 (11); if enemy intends to attack, Enter Calm. | 1E, Deal 8 (11), unconditionally Enter Calm. | `APPROXIMATED` — Missing enemy-attacking condition. |
| `wa_inner_peace` | Inner Peace | StS 1: 1E, If in Calm, Draw 3 (4); **else** Enter Calm. | 1E, **Both** Enter Calm AND Draw 2 (3)! | `MISMATCH / BUG` — Grants both stance + draw unconditionally. |
| `wa_like_water` | Like Water | StS 1: 1E Power, If you end turn **in Calm**, gain 5 (7) Block. | 1E Power, Gain 5 (7) Metallicize (triggers in *any* stance). | `MISMATCH / BUG` — Triggers in Wrath/None instead of only Calm. |
| `wa_mental_fortress` | Mental Fortress | StS 1: 1E Power, Gain 4 (6) Block whenever you **change Stances**. | 1E Power, Gain 2 (3) `after_image` (Block on every card). | `MISMATCH / BUG` — Triggers on every card instead of Stance changes. |
| `wa_pray` | Pray | StS 1: 1E, 3 (4) Mantra, shuffle Insight into draw. | 1E, 3 (4) Mantra, shuffle Insight into draw. | `EXACT` |
| `wa_sanctity` | Sanctity | StS 1: 1E, 6 (9) Block; if last card was Skill, Draw 2. | 1E, 6 (9) Block, unconditionally Draw 2. | `APPROXIMATED` — Missing last-card-Skill condition. |
| `wa_sands_of_time` | Sands of Time | StS 1: **4E**, Retain, Deal 20 (26); **-1 cost when Retained**. | Static **3E (2E)**, Retain, Deal 20 (26). | `APPROXIMATED` — Static cost instead of Retain cost reduction. |
| `wa_signature_move` | Signature Move | StS 1: 2E, Only if **only Attack in hand**. Deal 30 (40). | 2E, Unconditionally playable, Deal 30 (40). | `MISMATCH / BUG` — Missing "only Attack in hand" restriction! |
| `wa_tantrum` | Tantrum | StS 1: 1E, Deal 3 ×3 (4), Enter Wrath, **shuffle into draw pile**. | 1E, Deal 3 ×3 (4), Enter Wrath (goes to discard). | `APPROXIMATED` — Discards instead of shuffling into draw pile. |
| `wa_wallop` | Wallop | StS 1: 2E, Deal 9 (12); gain Block = **unblocked damage dealt**. | 2E, Deal 9 (12), gain flat 9 (12) Block. | `MISMATCH / BUG` — Doesn't scale Block with Wrath/Divinity/Str/Vuln! |
| `wa_wheel_kick` | Wheel Kick | StS 1: 2E, Deal 15 (20), Draw 2. | 2E, Deal 15 (20), Draw 2. | `EXACT` |
| `wa_worship` | Worship | StS 1: 2E (Retain+), Gain 5 Mantra. | 2E (Retain+), Gain 5 Mantra. | `EXACT` |
| `wa_blasphemy` | Blasphemy | StS 1: 1E (Retain+), Enter Divinity. **Die next turn.** Exhaust. | 1E (Retain+), Enter Divinity. Exhaust. **Never kills player!** | `MISMATCH / BUG` — Missing "Die next turn" drawback! |
| `wa_brilliance` | Brilliance | StS 1: 1E, Deal 12 (16) + **total Mantra gained this combat**. | 1E, Deal 14 (18) + Arcana bonus. | `APPROXIMATED` — Missing Mantra-gained scaling. |
| `wa_devotion` | Devotion | StS 1: 1E Power, Start of turn gain 2 (3) Mantra. | 1E Power, One-time 4 (6) Mantra + 2 (3) Str. | `MISMATCH / BUG` — One-time Mantra + Strength instead of per-turn Mantra. |
| `wa_judgment` | Judgment | StS 1: 1E Skill, If enemy HP ≤ 30 (40), set HP to 0 (no Exhaust). | 1E Attack, Deal 30 (40) unblockable dmg. Exhaust. | `MISMATCH / BUG` — Attack scaling with Wrath/Str instead of HP threshold execute. |
| `wa_ragnarok` | Ragnarok | StS 1: 3E, Deal 5 (6) to random enemy 5 (6) times. | 3E, Deal 5 (6) to random enemy 5 (6) times. | `EXACT` |
| `wa_scrawl` | Scrawl | StS 1: 1E (0E), Draw until hand is full (10). Exhaust. | 1E (0E), Draw flat 5 cards. Exhaust. | `APPROXIMATED` — Flat Draw 5 instead of fill-to-10. |
| `wa_spirit_shield` | Spirit Shield | StS 1: 2E, Gain 3 (4) Block **per other card in hand**. | 2E, Flat 18 (24) Block. | `APPROXIMATED` — Flat Block instead of hand-size scaling. |
| `wa_vault` | Vault | StS 1: 3E (2E), **Take an extra turn** (skip enemy turn). Exhaust. | 3E (2E), +3 Energy & Draw 5. Exhaust. | `MISMATCH / BUG` — Doesn't skip enemy turn or reset turn triggers. |
| `wa_rushdown` | Rushdown | StS 1: 1E (0E) Power, Draw 2 whenever you enter Wrath. | 1E (0E) Power, `rushdown: 2`. | `EXACT` |
| `wa_talk_to_the_hand` | Talk to the Hand | StS 1: 1E, Deal 5 (7), on **unblocked Attack** gain 2 (3) Block. Exhaust. | 1E, Deal 5 (7), triggers on *any* `rawDamage > 0` (even non-attacks/blocked). | `MISMATCH / BUG` — Engine trigger too broad (fires on Poison/Orbs/blocked hits). |
| `wa_deva_form` | Deva Form | StS 1: 3E Power, Ethereal (no Ethereal+), +1/+2/+3... Energy/turn. | 3E Power, Ethereal (no Ethereal+), `deva: 1`. | `EXACT` |
| `wa_wish` | Wish | StS 1: 3E, **Choose ONE:** 3 (4) Str, 6 (8) Plated Armor, or 25 (30) Gold. Exhaust. | 3E, Grants **ALL THREE** (4/5 Str + 8/10 Plated + 35/50 Souls)! Exhaust. | `MISMATCH / BUG` — Grants all 3 choices at once! |

---

### 4.5 The Necrobinder (`src/data/cards/necrobinder.ts` — 34 Cards)

| ID | Name | Source & Intended StS 2 Behavior | Current Soulslay Implementation | Status |
|---|---|---|---|---|
| `nb_strike` | Strike | StS 2: 1E, Deal 6 (9). | 1E, Deal 6 (9). | `EXACT` |
| `nb_defend` | Defend | StS 2: 1E, 5 (8) Block. | 1E, 5 (8) Block. | `EXACT` |
| `nb_bodyguard` | Bodyguard | StS 2: 1E, **Summon 5 (7)** (increase Osty companion HP). | 1E, Gain 6 (9) `bone_armor` status. | `MISMATCH / BUG` — Osty pet doesn't exist; approximated as Bone Armor. |
| `nb_unleash` | Unleash | StS 2: 1E, Deal 6 (9) + **Osty attacks for Osty's HP**. | 1E, Deal 6 (9) + Apply 5 (8) Doom. | `MISMATCH / BUG` — No Osty pet attack; replaced with Doom! |
| `nb_blight_strike` | Blight Strike | StS 2: 1E, Deal 8 (10), Apply Doom = unblocked dmg. | 1E, Deal 7 (10), Apply 7 (10) Doom. | `APPROXIMATED` — Fixed Doom instead of unblocked-damage Doom. |
| `nb_bone_shards` | Bone Shards | StS 2: 1E, Osty deals dmg to ALL & dies (or Summon/AOE). | 1E, Deal 5 (8) to ALL, Gain 4 (6) Bone Armor. | `APPROXIMATED` — No Osty pet entity. |
| `nb_defile` | Defile | StS 2: 1E, Ethereal, Deal 13 (17) dmg (or Doom). | 1E Skill, Apply 12 (16) Doom. | `APPROXIMATED` — Pure Doom skill. |
| `nb_grave_warden` | Grave Warden | StS 2: 1E, 8 (10) Block, Add Soul to draw/hand. | 1E, 7 (10) Block, Add Soul to hand. | `EXACT` |
| `nb_scourge` | Scourge | StS 2: 1E, Apply 13 (16) Doom, Draw 1 (2). | 1E, Apply 10 (14) Doom, Draw 1. | `EXACT` |
| `nb_soul_storm` | Soul Storm | StS 2: 1E, Deal 9 + 2 (3) per Exhausted Soul. | 1E, Deal 4 (6) per card in Exhaust pile. | `APPROXIMATED` — Scales with all Exhausted cards instead of Souls. |
| `nb_wither` | Wither | StS 2: 1E, Deal 6 (8), Weak + Doom. | 1E, Deal 6 (8), 2 Weak, 4 Doom. | `EXACT` |
| `nb_osty_bite` | Osty's Bite | Soulslay Original (Osty-themed) | 0E, Deal 5 (8), Gain 3 Bone Armor. | `SOULSLAY ORIGINAL` |
| `nb_graveblast` | Graveblast | StS 2: 1E, Deal 4 (6), return card from exhaust / Soul synergy. | 1E, Deal 8 (11), Add Soul to hand. | `APPROXIMATED` — Generates Soul instead of exhaust recovery. |
| `nb_bone_wall` | Bone Wall | Soulslay Original | 1E, 5 (7) Block + 5 (7) Bone Armor. | `SOULSLAY ORIGINAL` |
| `nb_ghoul_grasp` | Ghoul Grasp | Soulslay Original | 1E, Deal 8 (11), 1 Vulnerable. | `SOULSLAY ORIGINAL` |
| `nb_spectral_lance` | Spectral Lance | Soulslay Original | 1E, Deal 7 (10) unblockable. | `SOULSLAY ORIGINAL` |
| `nb_dirge` | Dirge | StS 2: XE, Summon 3×X & Add X Souls. | 2E, 11 (15) Doom to ALL, Add 2 Souls. | `APPROXIMATED` — 2E AoE Doom + Souls instead of X-cost Summon + Souls. |
| `nb_harvest` | Harvest | StS 2: 1E, Deal 9 (12) + Soul/resource harvest. | 1E, Deal 9 (12), Gain 15 Souls. | `EXACT` |
| `nb_lethality` | Lethality | StS 2: 1E Power, First Attack each turn deals +50% (75%) dmg. | 1E Power, +2 (3) Str & 6 (9) Bone Armor. | `MISMATCH / BUG` — Flat Str + Bone Armor instead of first-attack multiplier. |
| `nb_oblivion` | Oblivion | StS 2: 0E/1E, Apply Doom whenever you play a card / Doom multiplier. | 1E, Double enemy Doom. Exhaust (no Exhaust+). | `APPROXIMATED` — Catalyst-for-Doom adaptation. |
| `nb_reap` | Reap | StS 2: 2E/3E, Deal 27 (33) or lifesteal Doom finisher. | 2E, Deal 14 (18), Lifesteal. | `APPROXIMATED` — Adapted as Lifesteal attack. |
| `nb_seance` | Seance | StS 2: 0E/1E, Ethereal, transform cards into Souls. | 1E (0E), Add 3 Souls to hand. Exhaust. | `APPROXIMATED` — Directly adds 3 Souls instead of transforming. |
| `nb_shroud` | Shroud | StS 2: 1E Power, Gain Block whenever you apply Doom. | 1E Skill, 9 (13) Block, 6 Doom to ALL. | `APPROXIMATED` — Skill instead of Doom-to-Block Power. |
| `nb_siphon` | Siphon | StS 2: 1E, Deal dmg + heal/drain. | 1E, Deal 8 (11), Heal 4 (6) HP. | `EXACT` |
| `nb_grim_toll` | Grim Toll | Soulslay Original | 2E, Deal 10 (14) & 9 (13) Doom to ALL. | `SOULSLAY ORIGINAL` |
| `nb_osty_rampage` | Osty's Rampage | Soulslay Original (Osty-themed) | 2E, Deal 6 (8) ×3 random, 6 (8) Bone Armor. | `SOULSLAY ORIGINAL` |
| `nb_plague_bell` | Plague Bell | Soulslay Original | 1E, 6 (9) Doom & 4 (6) Poison to ALL. | `SOULSLAY ORIGINAL` |
| `nb_reanimate` | Reanimate | StS 2: 3E, Summon 20 (25) Osty HP. | 2E, Gain 18 (25) Bone Armor. | `APPROXIMATED` — Bone Armor instead of Osty HP. |
| `nb_demesne` | Demesne | StS 2: 3E (2E) Power, Ethereal, +1E & +1 Draw/turn. | 3E (2E) Power, 20 Bone Armor, 4 FNP, 1 Dark Embrace. | `APPROXIMATED` — Exhaust/Bone Armor package instead of +E/+Draw Power. |
| `nb_end_of_days` | End of Days | StS 2: 3E, Apply 29 (39) Doom to ALL & Kill Doomed enemies. | 3E, Apply 29 (39) Doom to ALL. Exhaust. | `EXACT` *(note: Soulslay Doom always executes immediately)* |
| `nb_times_up` | Time's Up | StS 2: 2E (1E), Deal dmg = enemy Doom (Exhaust). | 2E (1E), Deal dmg = enemy Doom ×2. Exhaust. | `EXACT` *(2× multiplier for Soulslay balance)* |
| `nb_requiem` | Requiem | StS 2: 2E (1E), Double Doom on ALL. Exhaust. | 2E (1E), Double Doom on ALL. Exhaust. | `EXACT` |
| `nb_funeral_pyre` | Funeral Pyre | Soulslay Original | 2E, Exhaust hand, Deal 8 (11) per card to ALL. Exhaust. | `SOULSLAY ORIGINAL` |
| `nb_pale_decree` | Pale Decree | Soulslay Original | 2E (1E) Power, 2 Intangible & 12 Bone Armor. | `SOULSLAY ORIGINAL` |

---

### 4.6 The Regent (`src/data/cards/regent.ts` — 30 Cards)

| ID | Name | Source & Intended StS 2 Behavior | Current Soulslay Implementation | Status |
|---|---|---|---|---|
| `rg_strike` | Strike | StS 2: 1E, Deal 6 (9). | 1E, Deal 6 (9). | `EXACT` |
| `rg_defend` | Defend | StS 2: 1E, 5 (8) Block. | 1E, 5 (8) Block. | `EXACT` |
| `rg_falling_star` | Falling Star | StS 2: **0E + 2 Stars**, Deal 7 (10), 1 Weak & 1 Vuln. | **1E + 0 Stars**, Deal 7 (10), 1 Weak & 1 Vuln. | `MISMATCH / BUG` — Costs Energy instead of 2 Stars (`starCost` missing)! |
| `rg_venerate` | Venerate | StS 2: 1E, Gain 2 (3) Stars. | 1E, Gain 2 (3) Stars. | `EXACT` |
| `rg_gathering_light` | Gathering Light | StS 2: 1E, 7 (10) Block, Gain 1 (2) Stars. | 1E, 7 (10) Block, Gain 1 (2) Stars. | `APPROXIMATED` *(StS 2 upgrade is 10 Block + 1 Star; close)* |
| `rg_starlight_slash` | Starlight Slash | Soulslay Original | 1E, Deal 8 (11), +1 Star. | `SOULSLAY ORIGINAL` |
| `rg_forge_hammer` | Forge Hammer | Soulslay Original | 1E, Forge +6 (9). | `SOULSLAY ORIGINAL` |
| `rg_crown_strike` | Crown Strike | Soulslay Original | 1E, Deal 7 (10), Forge +4. | `SOULSLAY ORIGINAL` |
| `rg_gilded_aegis` | Gilded Aegis | Soulslay Original | 1E, 8 (11) Block, Forge +3. | `SOULSLAY ORIGINAL` |
| `rg_solar_flare` | Solar Flare | Soulslay Original | 1E, Deal 6 (9) to ALL, +1 Star. | `SOULSLAY ORIGINAL` |
| `rg_astral_pulse` | Astral Pulse | Soulslay Original | 1E, Spend all Stars: 6 (9) dmg/Star to ALL. | `SOULSLAY ORIGINAL` |
| `rg_celestial_ward` | Celestial Ward | Soulslay Original | 1E, 6 (9) Block, Draw 1. | `SOULSLAY ORIGINAL` |
| `rg_scepter_bash` | Scepter Bash | Soulslay Original | 2E, Deal 13 (18), +2 Stars. | `SOULSLAY ORIGINAL` |
| `rg_lunar_shield` | Lunar Shield | Soulslay Original | 0E, 5 (8) Block, +1 Star. | `SOULSLAY ORIGINAL` |
| `rg_royal_decree` | Royal Decree | StS 2: Star-synergy draw/buff card. | 1E, +2 (3) Stars, Draw 2. | `APPROXIMATED` — Adapted to Energy-only. |
| `rg_furnace` | Furnace | StS 2: 1E Power, Start of turn **Forge 4 (6)**. | 1E Power, One-time Forge +8 (12) & +2 (3) Str. | `APPROXIMATED` — One-time Forge + Str instead of per-turn Forge. |
| `rg_orbit` | Orbit | StS 2: 2E Power, Every 4 Energy spent, gain 1 Energy. | 1E Power, One-time +3 (4) Stars & +1 (2) Energy. | `APPROXIMATED` — One-time Star/Energy burst instead of recurring Energy Power. |
| `rg_radiant_lance` | Radiant Lance | Soulslay Original | 1E, Deal 10 (14) unblockable. | `SOULSLAY ORIGINAL` |
| `rg_starfall` | Starfall | Soulslay Original | 2E, Deal 5 (7) ×3 random, +2 (3) Stars. | `SOULSLAY ORIGINAL` |
| `rg_imperial_march` | Imperial March | Soulslay Original | 1E, 10 (14) Block, Forge +6 (9). | `SOULSLAY ORIGINAL` |
| `rg_comet_crash` | Comet Crash | Soulslay Original | 2E, Deal 16 (22), 2 Vuln. | `SOULSLAY ORIGINAL` |
| `rg_golden_bastion` | Golden Bastion | Soulslay Original | 2E, 14 (18) Block, 4 Plated Armor. | `SOULSLAY ORIGINAL` |
| `rg_constellation` | Constellation | StS 2: Star-synergy Skill. | 0E, +3 (5) Stars. Exhaust. | `APPROXIMATED` — Energy-only Star generator. |
| `rg_eclipse` | Eclipse | StS 2: Star/debuff Skill. | 2E, 3 (4) Weak to ALL, 12 (16) Block, +2 (3) Stars. | `APPROXIMATED` — Energy-only adaptation. |
| `rg_supernova` | Supernova | StS 2: Star-spending AoE finisher. | 2E, Spend all Stars: 12 (16) dmg/Star to ALL. | `APPROXIMATED` — Spends all Stars instead of fixed Star cost. |
| `rg_crown_of_stars` | Crown of Stars | Soulslay Original | 2E (1E) Power, +5 Stars, +2 Str, +2 Dex. | `SOULSLAY ORIGINAL` |
| `rg_genesis` | Genesis | StS 2: 2E Power, Start of turn gain 2 (3) Stars. | 2E Power, One-time Forge +15 (22) & +3 (4) Stars. | `APPROXIMATED` — One-time Forge/Stars instead of per-turn Star Power. |
| `rg_dominion` | Dominion | Soulslay Original | 2E (1E), 20 Block, +3 Stars, Draw 3. Exhaust. | `SOULSLAY ORIGINAL` |
| `rg_zenith` | Zenith | Soulslay Original | 3E, Deal 28 (38) to ALL, +3 Stars. | `SOULSLAY ORIGINAL` |
| `rg_royal_tribute` | Royal Tribute | Soulslay Original | 1E, +40 (60) Souls, +3 (4) Stars. Exhaust. | `SOULSLAY ORIGINAL` |

---

### 4.7 Colorless, Special Tokens, Statuses & Curses (`src/data/cards/colorless.ts` — 29 Cards)

| ID | Name | Source & Intended StS 1+2 Behavior | Current Soulslay Implementation | Status |
|---|---|---|---|---|
| `shiv` | Shiv | StS 1/2: 0E, Deal 4 (6), Exhaust. | 0E, Deal 4 (6), `isShiv`, Exhaust. | `EXACT` |
| `miracle` | Miracle | StS 1: 0E, Retain, +1 (2) Energy. Exhaust. | 0E, Retain, +1 (2) Energy. Exhaust. | `EXACT` |
| `soul_card` | Soul | StS 2: 0E, Draw 2 (3). Exhaust. | 0E, Draw 2 (3). Exhaust. | `EXACT` |
| `sovereign_blade` | Sovereign Blade | StS 2: 2E, Retain, Deal dmg = Forged total. | 2E (1E+), Retain, Deal 10 (14) + Forge + Arcana. | `APPROXIMATED` — Hardcoded base 10 (+Arcana) instead of pure Forge total. |
| `insight_card` | Insight | StS 1: 0E, Retain, Draw 2 (3). Exhaust. | 0E, Retain, Draw 2 (3). Exhaust. | `EXACT` |
| `smite_card` | Smite | StS 1: 1E, Retain, Deal 12 (16). Exhaust. | 1E, Retain, Deal 12 (16). Exhaust. | `EXACT` |
| `safety_card` | Safety | StS 1: 1E, Retain, 12 (16) Block. Exhaust. | 1E, Retain, 12 (16) Block. Exhaust. | `EXACT` |
| `cl_apotheosis` | Apotheosis | StS 1/2: 2E (1E), Upgrade ALL cards for combat. Exhaust. | 2E (1E), `upgrade_all_cards`. Exhaust. | `EXACT` |
| `cl_bandage_up` | Bandage Up | StS 1/2: 0E, Heal 4 (6). Exhaust. | 0E, Heal 4 (6). Exhaust. | `EXACT` |
| `cl_blind` | Blind | StS 1/2: 0E, 2 Weak (to ALL+). | 0E, 2 Weak (to ALL+, but still needs single target click). | `EXACT` *(minor UI targeting quirk on+)* |
| `cl_dark_shackles` | Dark Shackles | StS 1/2: 0E, Enemy loses 9 (15) Str **for 1 turn**. Exhaust. | 0E, Enemy loses 4 (6) Str **permanently**. Exhaust. | `APPROXIMATED` — Permanent -4/-6 Str instead of 1-turn -9/-15. |
| `cl_dramatic_entrance` | Dramatic Entrance | StS 1/2: 0E, Innate, Deal 8 (12) to ALL. Exhaust. | 0E, Innate, Deal 8 (12) to ALL. Exhaust. | `EXACT` |
| `cl_finesse` | Finesse | StS 1/2: 0E, 2 (4) Block, Draw 1. | 0E, 2 (4) Block, Draw 1. | `EXACT` |
| `cl_flash_of_steel` | Flash of Steel | StS 1/2: 0E, Deal 3 (6), Draw 1. | 0E, Deal 3 (6), Draw 1. | `EXACT` |
| `cl_good_instincts` | Good Instincts | StS 1/2: 0E, 6 (9) Block. | 0E, 6 (9) Block. | `EXACT` |
| `cl_hand_of_greed` | Hand of Greed | StS 1/2: 2E, Deal 20 (25); if **Fatal**, +20 (25) Gold. | 2E, Deal 20 (25), unconditionally +20 (30) Souls. | `APPROXIMATED` — Missing Fatal condition (always grants Souls). |
| `cl_master_of_strategy` | Master of Strategy | StS 1/2: 0E, Draw 3 (4). Exhaust. | 0E, Draw 3 (4). Exhaust. | `EXACT` |
| `cl_panacea` | Panacea | StS 1/2: 0E, 1 (2) Artifact. Exhaust. | 0E, 1 (2) Artifact. Exhaust. | `EXACT` |
| `cl_swift_strike` | Swift Strike | StS 1/2: 0E, Deal 7 (10). | 0E, Deal 7 (10). | `EXACT` |
| `cl_trip` | Trip | StS 1/2: 0E, 2 Vuln (to ALL+). | 0E, 2 Vuln (to ALL+, still needs single target click). | `EXACT` *(minor UI targeting quirk on+)* |
| `wound` | Wound | StS 1/2: Unplayable Status. | Unplayable Status. | `EXACT` |
| `dazed` | Dazed | StS 1/2: Unplayable, Ethereal Status. | Unplayable, Ethereal Status. | `EXACT` |
| `burn` | Burn | StS 1/2: Unplayable. **At EOT, take 2 damage.** | Unplayable. **Does nothing at EOT!** | `MISMATCH / BUG` — Missing 2 EOT damage! |
| `void_status` | Void | StS 1/2: Unplayable, Ethereal. **When drawn, lose 1 Energy.** | Unplayable, Ethereal. **No Energy loss on draw!** | `MISMATCH / BUG` — Missing -1 Energy on draw! |
| `slimed` | Slimed | StS 1/2: 1E, Exhaust. | 1E, Exhaust. | `EXACT` |
| `ascenders_bane` | Ascender's Bane | StS 1/2: Unplayable, Ethereal, Cannot be removed from deck. | Unplayable, Ethereal (removable at Bonfire/Shop). | `APPROXIMATED` — Can be purified at Bonfire/Shop. |
| `regret` | Regret | StS 1/2: Unplayable. **At EOT, lose HP = cards in hand.** | Unplayable. **Does nothing at EOT!** | `MISMATCH / BUG` — Missing EOT HP loss! |
| `doubt` | Doubt | StS 1/2: Unplayable. **At EOT, gain 1 Weak.** | Unplayable. **Does nothing at EOT!** | `MISMATCH / BUG` — Missing EOT Weak! |
| `pain` | Pain | StS 1/2: Unplayable. **Lose 1 HP when playing another card.** | Unplayable. **Does nothing when playing cards!** | `MISMATCH / BUG` — Missing on-card-play HP loss! |

---

### 4.8 Soulslay Original Prototype Cards (`src/data/cards.ts` — 30 Cards)

All 30 legacy prototype cards in `src/data/cards.ts` are original Soulslay designs preserved for save/drop compatibility:

| ID | Name | Current Soulslay Implementation | Status |
|---|---|---|---|
| `ashen_strike` | Ashen Strike | 1E, Deal 6 (9). | `SOULSLAY ORIGINAL` |
| `iron_guard` | Iron Guard | 1E, 5 (8) Block. | `SOULSLAY ORIGINAL` |
| `heavy_cleave` | Heavy Cleave | 2E, Deal 10 (13), 2 (3) Vuln. | `SOULSLAY ORIGINAL` |
| `venom_shiv` | Venom Shiv | 1E, Deal 4 (6), 3 (5) Poison. | `SOULSLAY ORIGINAL` |
| `shadow_step` | Shadow Step | 1E, 4 (6) Block, Draw 1 (2). | `SOULSLAY ORIGINAL` |
| `searing_greatsword` | Searing Greatsword | 2E, Deal 12 (+4 per upg, max +5). | `SOULSLAY ORIGINAL` |
| `crimson_whirlwind` | Crimson Whirlwind | 1E, Deal 8 (12) to ALL. | `SOULSLAY ORIGINAL` |
| `iron_fortress` | Iron Fortress | 1E, 8 (11) Block, Draw 1. | `SOULSLAY ORIGINAL` |
| `blood_oath` | Blood Oath | 0E, Lose 3 HP, +2E, Draw 2 (3). | `SOULSLAY ORIGINAL` |
| `undying_vigor` | Undying Vigor | 1E Power, +2 (3) Str, 3 (4) Metallicize. | `SOULSLAY ORIGINAL` |
| `reaper_slam` | Reaper Slam | 2E, Deal 6 (9) to ALL, Lifesteal, Exhaust. | `SOULSLAY ORIGINAL` |
| `blight_flask` | Blight Flask | 1E, 5 (7) Poison, 1 (2) Weak. | `SOULSLAY ORIGINAL` |
| `dagger_flurry` | Dagger Flurry | 1E, Add 2 (3) Thrown Daggers to hand. | `SOULSLAY ORIGINAL` |
| `serpent_fangs` | Serpent Fangs | 1E, Deal 4 (5) ×2, 2 (4) Bleed. | `SOULSLAY ORIGINAL` |
| `plague_burst` | Plague Burst | 1E (0E), Double Poison, Exhaust. | `SOULSLAY ORIGINAL` |
| `toxic_harvest` | Toxic Harvest | 1E, Deal 2 (3) dmg per Poison stack. | `SOULSLAY ORIGINAL` |
| `night_veil` | Night Veil | 1E Power, +2 (3) Dex, +2 (3) Thorns. | `SOULSLAY ORIGINAL` |
| `death_knell` | Death Knell | 1E, Apply 8 (12) Doom. | `SOULSLAY ORIGINAL` |
| `soul_rend` | Soul Rend | 2E, Deal 10 (14) arcane, 10 (14) Doom, +12 (18) Souls. | `SOULSLAY ORIGINAL` |
| `ash_pyre` | Ash Pyre | 1E, Exhaust 1 random, Deal 14 (19) arcane to ALL. | `SOULSLAY ORIGINAL` |
| `grave_echo` | Grave Echo | 1E, Deal 5 (7) + 4 (6) per Exhausted card. | `SOULSLAY ORIGINAL` |
| `wither_hex` | Wither Hex | 1E (0E), 2 Weak & 2 Vuln to ALL. | `SOULSLAY ORIGINAL` |
| `wrath_vow` | Vow of Wrath | 1E, Deal 7 (11), Enter Wrath. | `SOULSLAY ORIGINAL` |
| `tranquil_prayer` | Tranquil Prayer | 1E, 6 (9) Block, Enter Calm. | `SOULSLAY ORIGINAL` |
| `penance_rite` | Rite of Penance | 1E (0E), Enter Penance (+2 Block/card), Draw 1. | `SOULSLAY ORIGINAL` |
| `kindled_spark` | Kindled Spark | 0E, +1 (2) Energy, Draw 1, Exhaust. | `SOULSLAY ORIGINAL` |
| `estus_sip` | Estus Sip | 1E, Heal 10 (16), Retain, Exhaust. | `SOULSLAY ORIGINAL` |
| `soul_tithe` | Soul Tithe | 1E, +25 (40) Souls, 5 (8) Block, Exhaust. | `SOULSLAY ORIGINAL` |
| `thrown_dagger` | Thrown Dagger | 0E, Deal 4 (6), Exhaust. | `SOULSLAY ORIGINAL` |
| `hollowing_curse` | Hollowing | Unplayable Curse. | `SOULSLAY ORIGINAL` |
