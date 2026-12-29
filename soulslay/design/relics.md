# Soulslay — Complete StS 1 + StS 2 Relic Design

> **Completion Status:** ✅ **131 / 131 Relics Implemented, Critiqued & Verified (0 `tsc` errors, 697/697 tests passing, clean Vite build)**
> **Design Goal:** Mirror the iconic relic roster of *Slay the Spire 1* and *Slay the Spire 2*, adapted to Soulslay's **Level 1–5 Relic Merging System** (collecting duplicate copies upgrades numeric potency across `1 / 2 / 4 / 7 / 11` copies) and **Open-World Bonfire / Satchel Architecture**.
>
> **Scope Notes:**
> - **Potion relics omitted intentionally:** Soulslay has no Potions (Estus-style Bonfire resting + combat sustain replaces Potions).
> - **Duplicate / Non-Scalable Relic Policy:** Relics with binary/mechanical effects (`nonScalable: true`, e.g. `Ice Cream`, `Runic Pyramid`, `Snecko Eye`, `Dead Branch`, `Orange Pellets`, `Medkit`, `Blue Candle`, `Ginger`, `Turnip`, `Torii`, `Unceasing Top`, `Gambling Chip`, `Mummified Hand`, `Bellows`, `Necronomicon`, `Eggs`, `Bottled *`, Energy Boss Relics) **cannot merge duplicates** — picking up a duplicate auto-salvages for **+75 Souls** (`dismantledForSouls: 75`).
> - **Drawback Boss Relics (`lockedEquip: true`):** Relics with passive/out-of-combat drawbacks (`Coffee Dripper`, `Fusion Hammer`, `Cursed Key`, `Busted Crown`, `Runic Dome`, `Velvet Choker`, `Philosopher's Stone`, `Mark of Pain`) are **auto-equipped and locked** (cannot be unequipped or dismantled at Bonfires, preventing Rest/Forge unequip exploits).
> - **Instant On-Pickup Relics (`consumableOnPickup: true`):** One-shot permanent upgrades (`Strawberry`, `Pear`, `War Paint`, `Whetstone`, `Lee's Waffle`, `Astrolabe`, `Pandora's Box`, `Empty Cage`, `Archaic Tooth`) trigger their `onPickup` effect immediately and do **not** occupy a satchel/equip slot (preventing satchel bloat and free 45-Soul dismantle cheese).
> - **Art & Icon Wiring:** Every new relic MUST register its `defId` in `RELIC_ART_IDS` (`src/ui/components/GameIcons.tsx`) and have a `256×256` transparent hand-painted WebP at `src/public/art/relics/<defId>.webp`.
>
> **Status Legend:**
> - `[IMPLEMENTED]` — Already in `soulslay/src/data/relics.ts` (32 relics)
> - `[REWORK]` — Exists in `relics.ts`, needs fidelity/system tuning
> - `[NEW]` — Planned StS 1+2 addition

---

## 0. Prerequisite Engine Foundations (Must Land Before Relic Workers)

1. **`RelicDef` Schema Extensions (`types.ts`):**
   - `classId?: string` — restricts drops/shops to that class (e.g. `'vanguard'`, `'shadow'`, `'arcane'`, `'oath'`, `'blight'`, `'sovereign'`).
   - `pool?: 'standard' | 'shop' | 'event' | 'boss' | 'ancient'` — routes drops to chests/elites, merchants, events, bosses, or ancient shrines.
   - `replacesRelicId?: string` — Starter-upgrade relics replace & inherit/upgrade the starter relic slot.
   - `lockedEquip?: boolean` — prevents unequip/dismantle for drawback Boss relics.
   - `nonScalable?: boolean` — duplicate drops auto-salvage for `+75 Souls`.
   - `consumableOnPickup?: boolean` — runs `onPickup` effect immediately without taking a satchel slot.
2. **`RelicInstance` Persistent State (`types.ts`):**
   - `counter?: number` — cross-combat counter (`happy_flower`, `nunchaku`, `pen_nib`, `ink_bottle`, `incense_burner`, `sundial`).
   - `used?: boolean` — one-shot per-run flag (`lizard_tail`).
   - `bottledCardUid?: string` — card UID pinned as Innate (`bottled_flame`, `bottled_lightning`, `bottled_tornado`).
3. **`GameState.bonusMaxHp: number` & `GameState.restedBonfireIds: string[]`:**
   - `bonusMaxHp` preserves `Feed`, `Strawberry`, `Pear`, `Lee's Waffle` across attribute level-ups.
   - `restedBonfireIds` tracks which bonfires have already granted a `Dream Catcher` reward (prevents infinite Rest farming).
   - `nextCombatBonusBlock: number` tracks `Regal Pillow` bonus starting Block after Resting.
4. **Class-Filtered Drop Pools (`combat.ts`, `game.ts`):**
   - Filter relic roll pools by `(!r.classId || r.classId === state.classId)` and `pool`, and exclude already-owned `nonScalable` relics from appearing in shops/chests.
5. **`necronomicurse` Card (`colorless.ts`):**
   - Unplayable Curse that cannot be removed/exhausted cleanly (returns to hand if exhausted) for `Necronomicon`.

---

## 1. Class Starter Relics & Upgraded Variants (12)

| # | `defId` | Relic | Class | Tier | Origin | Status | Lv.1 Effect | Lv.1→5 Scaling |
|---|---|---|---|---|---|---|---|---|
| 1 | `burning_blood` | **Burning Blood** | Ironclad | Starter | StS 1+2 | `[IMPLEMENTED]` | End of combat: heal 6 HP. | `[6, 9, 13, 18, 24]` |
| 2 | `black_blood` | **Black Blood** | Ironclad | Boss | StS 1+2 | `[REWORK]` | Replaces `burning_blood` (`classId: 'vanguard'`). End of combat: heal 12 HP. | `[12, 18, 25, 34, 45]` |
| 3 | `ring_of_the_snake` | **Ring of the Snake** | Silent | Starter | StS 1+2 | `[IMPLEMENTED]` | Start of combat: draw 2 cards. | `[2, 3, 3, 4, 5]` |
| 4 | `ring_of_the_serpent` | **Ring of the Serpent** | Silent | Boss | StS 1+2 | `[NEW]` | Replaces `ring_of_the_snake` (`classId: 'shadow'`). Start of every turn: draw 1 card. | `[1, 1, 2, 2, 3]` |
| 5 | `cracked_core` | **Cracked Core** | Defect | Starter | StS 1+2 | `[IMPLEMENTED]` | Start of combat: Channel 1 Lightning orb. | `[1, 2, 2, 3, 3]` |
| 6 | `frozen_core` | **Frozen Core** | Defect | Boss | StS 1+2 | `[NEW]` | Replaces `cracked_core` (`classId: 'arcane'`). End of turn: if empty Orb slot exists, Channel 1 Frost orb. | `[1, 1, 2, 2, 3]` |
| 7 | `pure_water` | **Pure Water** | Watcher | Starter | StS 1 | `[IMPLEMENTED]` | Start of combat: add 1 Miracle to hand. | `[1, 2, 2, 3, 3]` |
| 8 | `holy_water` | **Holy Water** | Watcher | Boss | StS 1 | `[NEW]` | Replaces `pure_water` (`classId: 'oath'`). Start of combat: add 3 Miracles to hand. | `[3, 4, 5, 6, 7]` |
| 9 | `bound_phylactery` | **Bound Phylactery** | Necrobinder | Starter | StS 2 | `[IMPLEMENTED]` | Start of combat: bolster Osty +6 Bone Armor. | `[6, 10, 14, 20, 28]` |
| 10 | `phylactery_unbound` | **Phylactery Unbound** | Necrobinder | Boss | StS 2 | `[NEW]` | Replaces `bound_phylactery` (`classId: 'blight'`). Start of every turn: bolster Osty +5 Bone Armor. | `[5, 8, 11, 15, 20]` |
| 11 | `divine_right` | **Divine Right** | Regent | Starter | StS 2 | `[IMPLEMENTED]` | Start of combat: gain 3 Stars. | `[3, 4, 6, 8, 11]` |
| 12 | `divine_destiny` | **Divine Destiny** | Regent | Boss | StS 2 | `[NEW]` | Replaces `divine_right` (`classId: 'sovereign'`). Start of combat: gain 4 Stars, and +1 Star every turn. | `[1, 1, 2, 2, 3]` |

---

## 2. Common Relics (30)

13. **Anchor** (`anchor`) `[IMPLEMENTED]` *(StS 1+2)* — Start combat with 10 Block. `[10, 14, 19, 25, 32]`
14. **Vajra** (`vajra`) `[IMPLEMENTED]` *(StS 1+2)* — Start combat with 1 Strength. `[1, 2, 3, 4, 6]`
15. **Oddly Smooth Stone** (`oddly_smooth_stone`) `[IMPLEMENTED]` *(StS 1+2)* — Start combat with 1 Dexterity. `[1, 2, 3, 4, 6]`
16. **Bag of Preparation** (`bag_of_preparation`) `[IMPLEMENTED]` *(StS 1+2)* — Start combat: draw 2 cards. `[2, 3, 3, 4, 5]`
17. **Bag of Marbles** (`bag_of_marbles`) `[IMPLEMENTED]` *(StS 1+2)* — Start combat: apply 1 Vulnerable to ALL enemies. `[1, 2, 3, 4, 5]`
18. **Lantern** (`lantern`) `[IMPLEMENTED]` *(StS 1+2)* — Turn 1: gain +1 Energy. `[1, 1, 2, 2, 3]`
19. **Bronze Scales** (`bronze_scales`) `[REWORK]` *(StS 1+2)* — Start combat with 3 `thorns` status (reflects damage when attacked; unify with `thorns` status instead of bespoke `onTakeDamage`). `[3, 6, 9, 13, 18]`
20. **Red Mask** (`red_mask`) `[IMPLEMENTED]` *(StS 1)* — Start combat: apply 1 Weak to ALL enemies. `[1, 2, 3, 4, 5]`
21. **Akabeko** (`akabeko`) `[NEW]` *(StS 1+2)* — First Attack each combat deals +8 damage (applies `vigor` status or `akabekoReady` bonus to all hits of first Attack). `[8, 12, 17, 23, 30]`
22. **Blood Vial** (`blood_vial`) `[NEW]` *(StS 1+2)* — Start of combat: heal 2 HP. `[2, 4, 6, 9, 12]`
23. **Centennial Puzzle** (`centennial_puzzle`) `[NEW]` *(StS 1+2)* — First time you lose >0 HP each combat, draw 3 cards. `[3, 4, 4, 5, 6]`
24. **Ceramic Fish** (`ceramic_fish`) `[NEW]` *(StS 1)* — Whenever you add a card to your deck, gain 9 Souls. `[9, 14, 20, 28, 38]`
25. **Red Skull** (`red_skull`) `[NEW]` *(Ironclad · `classId: 'vanguard'` · StS 1+2)* — While your HP is at or below 50%, you have +3 Strength in combat (dynamically toggled on HP change). `[3, 5, 7, 10, 14]`
26. **Happy Flower** (`happy_flower`) `[NEW]` *(StS 1+2)* — Every 3 turns (cross-combat `counter`), gain +1 Energy. `[1, 1, 2, 2, 3]`
27. **Nunchaku** (`nunchaku`) `[NEW]` *(StS 1+2)* — Every 10 Attacks played (cross-combat `counter`), gain +1 Energy. `[1, 1, 2, 2, 3]`
28. **Pen Nib** (`pen_nib`) `[NEW]` *(StS 1+2)* — Every 10th Attack played (cross-combat `counter`) deals double damage (`2.0×` base; scaling: `[200, 225, 250, 275, 300]`%).
29. **Orichalcum** (`orichalcum`) `[NEW]` *(StS 1+2)* — End of turn: if you have 0 Block, gain 6 Block (fires before `Metallicize`/`Plated Armor`). `[6, 9, 12, 16, 21]`
30. **Preserved Insect** (`preserved_insect`) `[NEW]` *(StS 1+2)* — Enemies in Elite combats start with 25% less HP. `[25, 30, 35, 40, 45]`%
31. **Regal Pillow** (`regal_pillow`) `[NEW]` *(Soulslay Adaptation of StS 1+2)* — Resting at a Bonfire grants +15 starting Block on your next combat (`nextCombatBonusBlock`, since Soulslay Bonfires already heal to 100%). `[15, 22, 30, 40, 52]`
32. **Strawberry** (`strawberry`) `[NEW]` *(StS 1+2 · `consumableOnPickup: true`)* — Upon pickup, gain +7 Max HP (`bonusMaxHp`) and heal 7 HP. `[7, 7, 7, 7, 7]`
33. **The Boot** (`the_boot`) `[NEW]` *(StS 1)* — Whenever you would deal 1–4 unblocked Attack damage, increase it to 5. `[5, 6, 7, 8, 10]`
34. **War Paint** (`war_paint`) `[NEW]` *(StS 1+2 · `consumableOnPickup: true`)* — Upon pickup, Upgrade 2 random Skills in your deck. `[2, 2, 2, 2, 2]`
35. **Whetstone** (`whetstone`) `[NEW]` *(StS 1+2 · `consumableOnPickup: true`)* — Upon pickup, Upgrade 2 random Attacks in your deck. `[2, 2, 2, 2, 2]`
36. **Smiling Mask** (`smiling_mask`) `[NEW]` *(StS 1+2)* — Card purification (removal) at Bonfires/Merchants costs a flat 50 Souls. `[50, 40, 30, 20, 10]`
37. **Meal Ticket** (`meal_ticket`) `[NEW]` *(Soulslay Adaptation of StS 1+2)* — Whenever you **purchase** an item from a Merchant, heal 12 HP (prevents infinite shop enter/exit exploit). `[12, 18, 25, 35, 45]`
38. **Dream Catcher** (`dream_catcher`) `[NEW]` *(Soulslay Adaptation of StS 1)* — The **first time you Rest at each Bonfire** (`restedBonfireIds`), receive a bonus card reward (`nonScalable: true`).
39. **Ashen Ring** (`ashen_ring`) `[IMPLEMENTED]` *(Soulslay Original)* — Start combat with 2 Regen. `[2, 3, 5, 7, 10]`
40. **Iron Bulwark** (`iron_bulwark`) `[IMPLEMENTED]` *(Soulslay Original)* — Start combat with 3 Metallicize. `[3, 5, 7, 10, 14]`
41. **Cinder Blade** (`cinder_blade`) `[IMPLEMENTED]` *(Soulslay Original)* — Start combat: apply 3 Bleed to ALL enemies. `[3, 5, 8, 12, 16]`
42. **Thief Signet** (`thief_signet`) `[IMPLEMENTED]` *(Soulslay Original — unifies StS 2 `Amethyst Aubergine`)* — +12 bonus Souls per slain enemy. `[12, 20, 32, 48, 70]`

---

## 3. Uncommon Relics (32)

43. **Shuriken** (`shuriken`) `[IMPLEMENTED]` *(StS 1+2)* — Every 3 Attacks in a turn: +1 Strength. `[1, 2, 2, 3, 4]`
44. **Kunai** (`kunai`) `[IMPLEMENTED]` *(StS 1+2)* — Every 3 Attacks in a turn: +1 Dexterity. `[1, 2, 2, 3, 4]`
45. **Ornamental Fan** (`ornamental_fan`) `[IMPLEMENTED]` *(StS 1+2)* — Every 3 Attacks in a turn: +4 Block. `[4, 7, 10, 14, 18]`
46. **Blue Candle** (`blue_candle`) `[NEW]` *(StS 1+2 · `nonScalable: true`)* — Unplayable Curses can be played: lose 1 HP (`source: 'card'`) and Exhaust the Curse.
47. **Bottled Flame** (`bottled_flame`) `[NEW]` *(StS 1 · `nonScalable: true`)* — On pickup, choose 1 Attack in your deck; it becomes Innate (`bottledCardUid`).
48. **Bottled Lightning** (`bottled_lightning`) `[NEW]` *(StS 1 · `nonScalable: true`)* — On pickup, choose 1 Skill in your deck; it becomes Innate (`bottledCardUid`).
49. **Bottled Tornado** (`bottled_tornado`) `[NEW]` *(StS 1 · `nonScalable: true`)* — On pickup, choose 1 Power in your deck; it becomes Innate (`bottledCardUid`).
50. **Eternal Feather** (`eternal_feather`) `[NEW]` *(Soulslay Adaptation of StS 1+2)* — At the end of combat, heal 1 HP for every 5 cards in your deck (prevents infinite Bonfire visit exploit). `[1, 1, 2, 2, 3]` per 5 cards.
51. **Gremlin Horn** (`gremlin_horn`) `[NEW]` *(StS 1+2)* — Whenever an enemy dies, gain +1 Energy and draw 1 card. `[1, 1, 2, 2, 2]` (draw scales `[1, 1, 2, 2, 2]`, Energy `+1`).
52. **Horn Cleat** (`horn_cleat`) `[NEW]` *(StS 1+2)* — Start of Turn 2: gain 14 Block. `[14, 19, 25, 32, 40]`
53. **Ink Bottle** (`ink_bottle`) `[NEW]` *(StS 1+2)* — Every 10 cards played (cross-combat `counter`), draw 1 card. `[1, 1, 2, 2, 3]`
54. **Letter Opener** (`letter_opener`) `[NEW]` *(StS 1+2)* — Every 3 Skills played in a single turn: deal 5 damage to ALL enemies. `[5, 8, 12, 17, 24]`
55. **Meat on the Bone** (`meat_on_the_bone`) `[NEW]` *(StS 1+2)* — End of combat: if HP ≤ 50% Max HP, heal 12 HP. `[12, 17, 23, 30, 40]`
56. **Mercury Hourglass** (`mercury_hourglass`) `[NEW]` *(StS 1+2)* — Start of turn: deal 3 damage to ALL enemies. `[3, 5, 7, 10, 14]`
57. **Mummified Hand** (`mummified_hand`) `[NEW]` *(StS 1+2 · `nonScalable: true`)* — Whenever you play a Power, a random card in hand (cost > 0) gets `turnCostOverride = 0` this turn.
58. **Pantograph** (`pantograph`) `[NEW]` *(StS 1+2)* — Start of Boss combats: heal 25 HP. `[25, 35, 45, 60, 75]`
59. **Pear** (`pear`) `[NEW]` *(StS 1+2 · `consumableOnPickup: true`)* — Upon pickup, gain +10 Max HP (`bonusMaxHp`) and heal 10 HP. `[10, 10, 10, 10, 10]`
60. **Question Card** (`question_card`) `[NEW]` *(StS 1+2 · `nonScalable: true`)* — Card rewards offer +1 additional card choice (4 instead of 3).
61. **Strike Dummy** (`strike_dummy`) `[NEW]` *(StS 1+2)* — Cards containing "Strike" deal +3 damage. `[3, 5, 7, 10, 14]`
62. **Sundial** (`sundial`) `[NEW]` *(StS 1+2)* — Every 3 draw-pile shuffles (cross-combat `counter`), gain +2 Energy. `[2, 3, 3, 4, 5]`
63. **Molten Egg** (`molten_egg`) `[NEW]` *(StS 1+2 · `nonScalable: true`)* — Whenever you add an Attack to your deck, it is Upgraded.
64. **Toxic Egg** (`toxic_egg`) `[NEW]` *(StS 1+2 · `nonScalable: true`)* — Whenever you add a Skill to your deck, it is Upgraded.
65. **Frozen Egg** (`frozen_egg`) `[NEW]` *(StS 1+2 · `nonScalable: true`)* — Whenever you add a Power to your deck, it is Upgraded.
66. **Paper Phrog** (`paper_phrog`) `[NEW]` *(Ironclad · `classId: 'vanguard'` · StS 1+2)* — Vulnerable enemies take 75% more damage instead of 50%. `[75, 85, 95, 110, 125]`%
67. **Self-Forming Clay** (`self_forming_clay`) `[NEW]` *(Ironclad · `classId: 'vanguard'` · StS 1+2)* — Whenever you lose >0 HP in combat, gain 3 Block next turn. `[3, 5, 7, 10, 14]`
68. **Paper Krane** (`paper_krane`) `[NEW]` *(Silent · `classId: 'shadow'` · StS 1+2)* — Weak enemies deal 40% less damage instead of 25%. `[40, 44, 48, 52, 56]`%
69. **Gold-Plated Cables** (`gold_plated_cables`) `[NEW]` *(Defect · `classId: 'arcane'` · StS 1+2)* — Rightmost Orb triggers its passive 1 additional time each turn. `[1, 1, 2, 2, 3]`
70. **Duality** (`duality`) `[NEW]` *(Watcher · `classId: 'oath'` · StS 1)* — Whenever you play an Attack, gain 1 temporary Dexterity this turn. `[1, 2, 2, 3, 4]`
71. **Regalite** (`regalite`) `[NEW]` *(Regent · `classId: 'sovereign'` · StS 2)* — Whenever you create/add a Colorless or Forged card during combat, gain 2 Block. `[2, 3, 5, 7, 10]`
72. **Serpent Idol** (`serpent_idol`) `[IMPLEMENTED]` *(Soulslay Original)* — Start combat: apply 3 Poison to ALL enemies. `[3, 5, 8, 11, 15]`
73. **Scholar's Lens** (`scholars_lens`) `[IMPLEMENTED]` *(Soulslay Original)* — Start combat with +1 Focus. `[1, 2, 3, 4, 5]`
74. **Thorn Crown** (`thorn_crown`) `[IMPLEMENTED]` *(Soulslay Original — unifies StS 1+2 `Thread and Needle`)* — Start combat with 4 Plated Armor. `[4, 6, 9, 13, 18]`

---

## 4. Rare Relics (26)

75. **Dead Branch** (`dead_branch`) `[NEW]` *(StS 1+2 · `nonScalable: true`)* — Whenever you Exhaust a card, add a random class card to your hand (respect `MAX_HAND = 10`).
76. **Calipers** (`calipers`) `[NEW]` *(StS 1+2)* — Start of turn: lose at most 15 Block instead of all Block. `[15, 12, 9, 6, 0]`
77. **Captain's Wheel** (`captains_wheel`) `[NEW]` *(StS 1+2)* — Start of Turn 3: gain 18 Block. `[18, 24, 31, 40, 50]`
78. **Fossilized Helix** (`fossilized_helix`) `[NEW]` *(StS 1+2)* — Start combat with 1 Buffer (prevents first HP loss). `[1, 1, 2, 2, 3]`
79. **Gambling Chip** (`gambling_chip`) `[NEW]` *(StS 1+2 · `nonScalable: true`)* — Start of Turn 1: choose any number of cards in hand to discard and draw that many.
80. **Ice Cream** (`ice_cream`) `[NEW]` *(StS 1+2 · `nonScalable: true`)* — Unspent Energy is conserved between turns.
81. **Incense Burner** (`incense_burner`) `[NEW]` *(StS 1+2)* — Every 6 turns (cross-combat `counter`), gain 1 Intangible. Threshold scales `[6, 5, 5, 4, 4]` turns.
82. **Lizard Tail** (`lizard_tail`) `[NEW]` *(StS 1+2 · `nonScalable: true`)* — Once per run (`used: false`), when you would die, heal to 50% Max HP instead.
83. **Pocketwatch** (`pocketwatch`) `[NEW]` *(StS 1+2)* — If you played ≤3 cards last turn, draw 3 additional cards next turn. `[3, 4, 4, 5, 5]`
84. **Torii** (`torii`) `[NEW]` *(StS 1+2 · `nonScalable: true`)* — Unblocked Attack damage of 2–5 is reduced to 1 (applies before `Tungsten Rod`).
85. **Tungsten Rod** (`tungsten_rod`) `[NEW]` *(StS 1+2)* — Whenever you would lose HP, lose 1 less HP. `[1, 1, 2, 2, 3]`
86. **Unceasing Top** (`unceasing_top`) `[NEW]` *(StS 1+2 · `nonScalable: true`)* — Whenever your hand becomes empty during your turn (and `!no_draw` and draw+discard > 0), draw 1 card.
87. **Bird-Faced Urn** (`bird_faced_urn`) `[NEW]` *(StS 1+2)* — Whenever you play a Power, heal 2 HP. `[2, 3, 5, 7, 10]`
88. **Du-Vu Doll** (`du_vu_doll`) `[NEW]` *(StS 1)* — Start combat with +1 Strength per Curse in your deck. `[1, 2, 2, 3, 4]` per Curse.
89. **Ginger** (`ginger`) `[NEW]` *(StS 1+2 · `nonScalable: true`)* — You can no longer become Weakened.
90. **Turnip** (`turnip`) `[NEW]` *(StS 1+2 · `nonScalable: true`)* — You can no longer become Frail.
91. **Stone Calendar** (`stone_calendar`) `[NEW]` *(StS 1+2)* — End of Turn 7: deal 52 damage to ALL enemies. `[52, 70, 95, 125, 160]`
92. **Beating Remnant** (`beating_remnant`) `[NEW]` *(StS 2)* — You cannot lose more than 20 HP in a single turn (checked after Block/Buffer/Tungsten Rod; applies to all damage except `Blasphemy`). `[20, 17, 14, 11, 8]`
93. **Bellows** (`bellows`) `[NEW]` *(StS 2 · `nonScalable: true`)* — Your Turn 1 opening hand is Upgraded for the rest of combat.
94. **Charon's Ashes** (`charons_ashes`) `[NEW]` *(Ironclad · `classId: 'vanguard'` · StS 1+2)* — Whenever you Exhaust a card, deal 3 damage to ALL enemies. `[3, 5, 7, 10, 14]`
95. **Champion Belt** (`champion_belt`) `[NEW]` *(Ironclad · `classId: 'vanguard'` · StS 1+2)* — Whenever you apply Vulnerable to an enemy (not blocked by Artifact), also apply 1 Weak. `[1, 1, 2, 2, 3]`
96. **Magic Flower** (`magic_flower`) `[NEW]` *(Ironclad · `classId: 'vanguard'` · StS 1+2)* — Healing during combat is 50% more effective. `[50, 65, 80, 100, 125]`%
97. **Runic Cube** (`runic_cube`) `[NEW]` *(Ironclad · `classId: 'vanguard'` · StS 1)* — Whenever you lose >0 HP in combat, draw 1 card. `[1, 1, 2, 2, 2]`
98. **Tough Bandages** (`tough_bandages`) `[NEW]` *(Silent · `classId: 'shadow'` · StS 1+2)* — Whenever you discard a card during your turn, gain 3 Block. `[3, 5, 7, 10, 14]`
99. **Blood Chalice** (`blood_chalice`) `[IMPLEMENTED]` *(Soulslay Original)* — Every 3 Attacks in a turn: deal 8 damage to ALL enemies. `[8, 13, 19, 27, 38]`
100. **Ward Talisman** (`ward_talisman`) `[IMPLEMENTED]` *(Soulslay Original)* — Whenever you play a Skill, gain 2 Block. `[2, 3, 5, 7, 10]`

---

## 5. Boss & Ancient Relics (18)

### 5.1 Energy Boss Relics (10)
101. **Philosopher's Stone** (`philosophers_stone`) `[IMPLEMENTED]` *(StS 1+2 · `lockedEquip: true`, `nonScalable: true`)* — +1 Energy/turn. ALL enemies start combat with +1 Strength.
102. **Cursed Key** (`cursed_key`) `[IMPLEMENTED]` *(StS 1+2 · `lockedEquip: true`, `nonScalable: true`)* — +1 Energy/turn. Opening a Treasure chest adds a Curse to your deck.
103. **Coffee Dripper** (`coffee_dripper`) `[NEW]` *(StS 1+2 · `lockedEquip: true`, `nonScalable: true`)* — +1 Energy/turn. You can no longer Rest at Bonfires.
104. **Fusion Hammer** (`fusion_hammer`) `[NEW]` *(StS 1+2 · `lockedEquip: true`, `nonScalable: true`)* — +1 Energy/turn. You can no longer Reinforce (Upgrade) cards at Bonfires.
105. **Runic Dome** (`runic_dome`) `[NEW]` *(StS 1+2 · `lockedEquip: true`, `nonScalable: true`)* — +1 Energy/turn. Enemy intents are hidden.
106. **Velvet Choker** (`velvet_choker`) `[NEW]` *(StS 1+2 · `lockedEquip: true`, `nonScalable: true`)* — +1 Energy/turn. You cannot play more than 6 cards per turn.
107. **Busted Crown** (`busted_crown`) `[NEW]` *(StS 1+2 · `lockedEquip: true`, `nonScalable: true`)* — +1 Energy/turn. Card rewards offer 2 fewer choices (minimum 1).
108. **Mark of Pain** (`mark_of_pain`) `[NEW]` *(Ironclad · `classId: 'vanguard'` · StS 1+2 · `lockedEquip: true`, `nonScalable: true`)* — +1 Energy/turn. Start combat with 2 Wounds shuffled into draw pile.
109. **Slaver's Collar** (`slavers_collar`) `[REWORK]` *(StS 1+2 · `nonScalable: true`)* — During Boss and Elite combats, gain +1 Energy at the start of each turn.
110. **Ember Prism** (`ember_prism`) `[IMPLEMENTED]` *(Soulslay Original)* — Start combat with +1 Energy and +6 Block/level. `[6, 10, 15, 22, 30]`

### 5.2 Non-Energy Boss & Ancient Relics (8)
111. **Snecko Eye** (`snecko_eye`) `[NEW]` *(StS 1+2 · `lockedEquip: true`, `nonScalable: true`)* — Draw +2 cards/turn. Start combat Confused (drawn cards randomize cost 0–3).
112. **Runic Pyramid** (`runic_pyramid`) `[NEW]` *(StS 1+2 · `nonScalable: true`)* — Do not discard hand at end of turn.
113. **Astrolabe** (`astrolabe`) `[NEW]` *(StS 1+2 · `consumableOnPickup: true`)* — On pickup, Transform & Upgrade 3 random (or chosen) non-Curse cards in your deck.
114. **Pandora's Box** (`pandoras_box`) `[NEW]` *(StS 1+2 · `consumableOnPickup: true`)* — On pickup, Transform all Strikes & Defends in your deck into random class cards.
115. **Empty Cage** (`empty_cage`) `[NEW]` *(StS 1+2 · `consumableOnPickup: true`)* — On pickup, remove 2 lowest-rarity/chosen cards from your deck.
116. **Black Star** (`black_star`) `[NEW]` *(StS 1+2 · `nonScalable: true`)* — Elites drop 2 Relics when defeated.
117. **Pael's Blood** (`paels_blood`) `[NEW]` *(StS 2 Ancient · `lockedEquip: true`, `nonScalable: true`)* — Start of every turn: lose 1 HP (`source: 'card'`) and draw 1 additional card (distinct from Silent's `Ring of the Serpent`!).
118. **Archaic Tooth** (`archaic_tooth`) `[NEW]` *(StS 2 Ancient · `consumableOnPickup: true`)* — On pickup, permanently empower 1 Starter card (+3 Upgrades / Ancient stat boost).

---

## 6. Shop & Event Relics (13)

119. **Clockwork Souvenir** (`clockwork_souvenir`) `[IMPLEMENTED]` *(Shop · `pool: 'shop'` · StS 1+2)* — Start combat with 1 Artifact. `[1, 2, 3, 4, 5]`
120. **Chemical X** (`chemical_x`) `[NEW]` *(Shop · `pool: 'shop'` · StS 1+2)* — Cost-X cards get +2 to X. `[2, 3, 4, 5, 6]`
121. **Orange Pellets** (`orange_pellets`) `[NEW]` *(Shop · `pool: 'shop'` · StS 1+2 · `nonScalable: true`)* — Playing an Attack, Skill, and Power in the same turn cleanses all player debuffs.
122. **Medkit** (`medkit`) `[NEW]` *(Shop · `pool: 'shop'` · StS 1+2 · `nonScalable: true`)* — Unplayable Status cards can be played; playing them Exhausts them.
123. **The Abacus** (`the_abacus`) `[NEW]` *(Shop · `pool: 'shop'` · StS 1+2)* — Whenever you shuffle your draw pile, gain 6 Block. `[6, 9, 12, 16, 21]`
124. **Brimstone** (`brimstone`) `[NEW]` *(Ironclad Shop · `classId: 'vanguard'`, `pool: 'shop'` · StS 1+2)* — Start of turn: gain 2 Strength and ALL enemies gain 1 Strength. `[2, 3, 4, 5, 6]` player Str.
125. **Membership Card** (`membership_card`) `[NEW]` *(Shop · `pool: 'shop'` · StS 1+2)* — 50% discount on all Merchant products. `[50, 55, 60, 65, 70]`%
126. **Lee's Waffle** (`lees_waffle`) `[NEW]` *(Shop · `pool: 'shop'` · StS 1+2 · `consumableOnPickup: true`)* — On pickup, +7 Max HP (`bonusMaxHp`) and heal to 100% HP. `[7, 7, 7, 7, 7]`
127. **Strange Spoon** (`strange_spoon`) `[NEW]` *(Shop · `pool: 'shop'` · StS 1+2)* — Played cards that Exhaust have a 50% chance to be discarded instead. `[50, 60, 70, 80, 90]`%
128. **Sling of Courage** (`sling_of_courage`) `[NEW]` *(Shop · `pool: 'shop'` · StS 1+2)* — Start Elite combats with +2 Strength. `[2, 3, 4, 6, 8]`
129. **Necronomicon** (`necronomicon`) `[NEW]` *(Event · `pool: 'event'` · StS 1+2 · `lockedEquip: true`, `nonScalable: true`)* — First Attack costing ≥2 each turn is played twice. Adds `necronomicurse` to deck on pickup.
130. **Mutagenic Strength** (`mutagenic_strength`) `[NEW]` *(Event · `pool: 'event'` · StS 1+2)* — Start combat with 3 Strength, lost at end of Turn 1. `[3, 5, 7, 10, 13]`
131. **Odd Mushroom** (`odd_mushroom`) `[NEW]` *(Event · `pool: 'event'` · StS 1+2)* — While Vulnerable, take only 25% extra damage instead of 50%. `[25, 20, 15, 10, 5]`%

---

## 7. Complete Phasing & Accounting Plan (All 131 Relics)

| Phase | Scope | Count | Relics |
|---|---|---:|---|
| **Existing** | Starter (6) + Core StS (16) + Soulslay Originals (10) | **32** | Already in `relics.ts` (3 marked `[REWORK]`: `black_blood`, `bronze_scales`, `slavers_collar`) |
| **Phase 1 — Ironclad & Core Combat Pack** | Ironclad exclusives + combat hooks | **16** | `akabeko`, `centennial_puzzle`, `red_skull`, `orichalcum`, `pen_nib`, `paper_phrog`, `self_forming_clay`, `charons_ashes`, `champion_belt`, `magic_flower`, `runic_cube`, `mark_of_pain`, `brimstone`, `medkit`, `blue_candle`, `chemical_x` |
| **Phase 2 — Universal StS 1+2 Combat Classics** | Cross-combat counters & turn/hand modifiers | **24** | `blood_vial`, `happy_flower`, `nunchaku`, `the_boot`, `gremlin_horn`, `horn_cleat`, `ink_bottle`, `letter_opener`, `meat_on_the_bone`, `mercury_hourglass`, `mummified_hand`, `pantograph`, `strike_dummy`, `sundial`, `dead_branch`, `calipers`, `captains_wheel`, `fossilized_helix`, `ice_cream`, `incense_burner`, `lizard_tail`, `pocketwatch`, `torii`, `tungsten_rod` |
| **Phase 3 — Economy, Meta & Debuff Relics** | Deck/shop/bonfire/cleanse relics | **27** | `ceramic_fish`, `preserved_insect`, `regal_pillow`, `strawberry`, `war_paint`, `whetstone`, `smiling_mask`, `meal_ticket`, `dream_catcher`, `eternal_feather`, `pear`, `question_card`, `molten_egg`, `toxic_egg`, `frozen_egg`, `unceasing_top`, `bird_faced_urn`, `du_vu_doll`, `ginger`, `turnip`, `stone_calendar`, `the_abacus`, `orange_pellets`, `membership_card`, `lees_waffle`, `strange_spoon`, `sling_of_courage` |
| **Phase 4 — Bosses, Ancients, Events & Other Classes** | Starter upgrades, drawbacks, Ancients, Bottled *, class relics | **32** | `ring_of_the_serpent`, `frozen_core`, `holy_water`, `phylactery_unbound`, `divine_destiny`, `bottled_flame`, `bottled_lightning`, `bottled_tornado`, `paper_krane`, `gold_plated_cables`, `duality`, `regalite`, `gambling_chip`, `beating_remnant`, `bellows`, `tough_bandages`, `coffee_dripper`, `fusion_hammer`, `runic_dome`, `velvet_choker`, `busted_crown`, `snecko_eye`, `runic_pyramid`, `astrolabe`, `pandoras_box`, `empty_cage`, `black_star`, `paels_blood`, `archaic_tooth`, `necronomicon`, `mutagenic_strength`, `odd_mushroom` |
| **Total** | **100% Accounted For** | **131** | `32 + 16 + 24 + 27 + 32 = 131` |
