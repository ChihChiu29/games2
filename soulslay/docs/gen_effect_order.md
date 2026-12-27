# Soulslay — Effect & Action Ordering Specification (`gen_effect_order.md`)

This document is the **single source of truth** for the exact execution order of combat phases, damage/block calculations, status expirations, relic hooks, and live UI previews in Soulslay. Every future card, relic, status, and enemy intent must conform to these rules so interactions stay predictable, bug-free, and Slay-the-Spire faithful.

---

## 1. Golden Rule: Single-Source-of-Truth Live Previews

**The UI must never display raw base numbers when modifiers are active.**
- **Enemy Intent Damage:** Displayed intent damage MUST be computed by the exact same `previewEnemyIntentDamage(combat, enemy)` function used during enemy attack execution. Applying `Weak`, gaining/removing `Vulnerable`, entering `Wrath`, gaining `Intangible` (clamps each hit to `1`, preserving `0`-damage hits), or an enemy gaining `Strength` **immediately** updates the displayed intent number.
  - Visual cues:
    - Effective < Base (e.g. enemy is `Weak` or player has `Intangible`): show reduced number in **teal/green** alongside struck-through base damage.
    - Effective > Base (e.g. `Strength`, `Vulnerable`, `Wrath`): show boosted number in **bright crimson**.
- **Player Hand Card Numbers:** Displayed damage and block values on cards in hand MUST be computed by `computeLiveCardMetrics(...)` / `previewCardDamage(...)` / `previewCardBlock(...)`:
  - **Default (not pointed at any enemy):** Uses **ONLY player info** (`Strength`, `Arcana`, `Accuracy` for Shivs, `Wrath` ×2, `Divinity` ×3, `Weak`, `Endurance`, `Dexterity`, `Frail`, per-card dynamic scaling) with `target = null`.
  - **Actively pointed at a specific enemy** (dragging targeting arrow over an enemy, or card selected + hovering an enemy): Dynamically includes that specific enemy's modifiers (e.g., `Vulnerable` ×1.5, `Bane` Poison double-hit) and `LETHAL` check.

---

## 2. Combat Lifecycle & Turn Phase Order

### Phase A: Battle Start (Once)
1. Initialize `maxEnergy` from `Focus` attribute (`3`, `+1` at Focus 10, `+2` at Focus 22), Orb slots (`3` for Defect, `1` for all other classes so cross-class Orb cards always work), and Necrobinder's `10` base `ostyHp` / `bone_armor`.
2. Apply starting `Block` from `Endurance` attribute (`+1` per point).
3. Apply innate `Strength` from `Might` attribute (`+1` per 3 points).
4. Shuffle deck into `drawPile` with `Innate` cards placed on top.
5. Apply Boss Relic combat-start drawbacks (e.g., *Philosopher's Stone* grants all enemies `+1 Strength`).
6. Fire **`onBattleStart`** relics in equipped left-to-right order (e.g. *Ember Prism*, *Cracked Core*, *Bound Phylactery*, *Pure Water*, *Divine Right*, *Ashen Ring*).
7. Begin Turn 1 (Phase B).

### Phase B: Start of Player Turn
1. Increment `turn` counter; reset `heartDamageThisTurn = 0` and `echoFormUsedThisTurn = false`.
2. Turn 2+ expirations: clear `flame_barrier`, trigger `blasphemy` lethal check, tick `bias` (`-1 Focus`, bypassing Artifact), `wraith_form` (`-1 Dexterity`, bypassing Artifact), `devotion` (`+Mantra`), `deva` (`+Energy`), `berserk` (`+Energy`), `fasting` (`-1 Energy`), `demon_form` / `ritual` (`+Strength`), `noxious` (`+Poison` to all enemies), and `intangible` (`-1`).
3. Reset `energy = maxEnergy` (+ `nextTurnEnergy` + `Plasma` Orb passives; Turn 1 `onBattleStart` bonus energy is preserved).
4. Clear remaining `block` (skipped on Turn 1, or if `barricade` / `blur` is active; `blur` decrements by 1). Apply `nextTurnBlock`.
5. Reset per-turn counters (`attacksPlayedThisTurn = 0`, `cardsPlayedThisTurn = 0`, `discardedThisTurn = 0`).
6. Process `Regen`: heal `X HP` and decrement by 1 — **skipped on Turn 1 if already at full HP** so no stack is wasted.
7. Process player start-of-turn DoTs (mitigated by **Ward** attribute, up to -60%):
   - `Poison`: take `Ward(poison)` HP loss (ignores Block), decrement `Poison` by 1.
   - `Bleed`: take `Ward(bleed)` HP loss (ignores Block), halve `Bleed` (`-ceil(bleed/2)`).
   - Check player defeat.
8. Draw hand: base `5` cards + `nextTurnDraw` + `Insight` extra-draw roll (`+1` card if triggered). Drawing `Void` loses `1` Energy; drawing `Endless Agony` adds a copy to hand (respecting hand limit `10`).
9. Fire **`onTurnStart`** relics in equipped order (e.g. *Ring of the Snake*, *Scholar's Lens* on Turn 1).

### Phase C: Playing a Card (Action Resolution)
1. Validate playability (`!unplayable`, `!pendingChoice`, `!forceEndTurn`, `getEffectiveCardCost <= energy` or `isXCost`, `starCost <= stars`, `requireAllAttacks`, `requireOnlyAttackInHand`, `requireEmptyDraw`, valid living target if `single_enemy`).
2. Deduct `energy` (all remaining energy for X-cost) and `starCost`; remove card from `hand`.
3. Resolve double-play buffs (`Echo Form` first card/turn, `Double Tap` next Attack, `Burst` next Skill). For **each copy** played:
   - Fire shared pre-hooks (`cardsPlayedThisTurn`, `Choke` HP loss on enemies, `Rage` Block on Attacks, `Pain` Curse HP loss, `Penance` +2 Block, `After Image` Block).
   - Execute each `EffectStep` **strictly in order** (pausing cleanly if an interactive `CombatChoice` opens — preserving `cardDamageDelta`/`cardBlockDelta`, per-play scaling, and any queued duplicate copies across `resolveCombatChoice`; stopping immediately if combat ends or lethal `Thorns` kills the player):
     - Each Attack hit against an enemy with `talk_to_the_hand > 0` grants Block (even if fully blocked by enemy Block).
     - Each Attack hit against an enemy with `thorns > 0` triggers enemy `Thorns` retaliation (absorbed by Block/Osty/Intangible/Buffer, NOT amplified by Wrath/Vulnerable, does NOT strip Plated Armor or trigger player Thorns loops, stops multi-hit loops if fatal).
     - `Corrupt Heart` caps HP loss at `200` per turn (`heartDamageThisTurn`).
     - `Artifact` blocks positive `DEBUFF_STATUSES` (including `fasting`, `choked`, `talk_to_the_hand`, `corpse_explosion`, `doom`) AND negative `strength`/`dexterity`/`focus_orb` debuffs; `temp_strength_down` (`Piercing Wail`, `Dark Shackles`) skips `gain_strength` if Artifact blocked `-Strength`.
     - `Havoc` (`play_top_draw_and_exhaust`) enforces card restrictions, fires pre/post card-play hooks (deferring post-hooks & scaling until any spawned `pendingChoice` resolves), and triggers per-play scaling (`Rampage`, `Glass Knife`, `Streamline`, `Steam Barrier`).
   - Apply per-play card scaling (`Rampage`, `Glass Knife`, `Streamline`, `Steam Barrier`).
   - Between duplicated copies, fire shared post-hooks; if `combat.result !== 'ongoing'` or `combat.forceEndTurn` became true (e.g., `Time Warp` on 12th card), cancel copy 2 and dispose the card without double-firing post-hooks.
4. Move played card: `Power` cards leave play cleanly (do NOT enter `exhaustPile`); `Exhaust` cards trigger `onCardExhausted` (`Feel No Pain`, `Dark Embrace`, `Sentinel`); others move to `discardPile`.
5. Fire shared post-hooks for the final copy: Boss reactions (`Curiosity` on Power, `Beat of Death`, `Time Eater` 12-card `Time Warp` which sets `forceEndTurn = true`), `lastCardType`, and relics (`onCardPlayed` → `onAttackPlayed` / `onSkillPlayed`).
6. If `forceExtraTurn` (`Vault`): run Phase D + Phase F skipping enemy turns. If `forceEndTurn` (`Conclude` or `Time Warp`): leave `forceEndTurn = true` on `CombatState` (blocking further plays) so UI runs full sequential enemy turn choreography.

### Phase D: End of Player Turn
1. Process player end-of-turn buffs: `Metallicize`, `Plated Armor`, `Like Water` (if in Calm), `Combust` (-1 HP, AoE damage), and Defect Orb passives (`Lightning`, `Frost`, `Dark` charge).
2. Process end-of-turn hand penalties (`Burn`/`Burn+` absorbed by Block/Osty/Intangible/Buffer without Wrath/Vulnerable scaling or Plated Armor strip; `Regret` direct HP loss; `Doubt` queued Weak; stopping immediately if `state.hp <= 0`).
3. Exit `Divinity` stance to `'none'` (triggering `Mental Fortress` Block and returning `Flurry of Blows` from discard pile).
4. Resolve remaining cards in `hand`: `Ethereal` exhausts; `Retain` (or `retain_hand` / `Equilibrium`) stays (`Sands of Time` reduces cost by 1); all others move to `discardPile`.
5. Expire `Flex` `strength_down` (bypassing Artifact) and clear turn-only buffs (`double_tap`, `burst`, `rage`, `no_draw`, `retain_hand`, enemy `choked`).
6. Decrement player `Weak` and `Frail` by 1, then apply any `Doubt` Weak so it persists into the next turn.
7. Check player **`Doom`** (e.g., `Soul Nexus`'s `Soul Drain`): if `playerStatuses.doom >= state.hp`, execute the player immediately (bypasses Block/Intangible, mirroring enemy Doom).

### Phase E: Enemy Turn (Left-to-Right, Sequentially Paced per Living Enemy)
> **Pacing Rule:** The goal is for the player to clearly understand what happened — enemies resolve **one-by-one** in the UI with a readable beat (~560 ms) between each enemy's action (see [gen_ui.md](gen_ui.md#4-action-pacing--deliberate-delays)), while the underlying engine step functions remain pure and synchronous for deterministic testing.

For each living enemy in order:
1. Clear enemy's `block` from the previous round.
2. Process enemy start-of-turn DoTs (ignore Block):
   - `Poison`: deal `poison` HP loss, decrement `Poison` by 1. Check enemy death.
   - `Bleed`: deal `bleed` HP loss, reduce `Bleed` by `ceil(bleed/2)`. Check enemy death.
   - If enemy died from DoTs, skip its intent and fire `onEnemyKilled`.
3. Execute enemy's `currentIntent`:
   - `block`: enemy gains Block.
   - `damage` (× `hits`): for each hit, compute damage via the canonical Enemy Damage Pipeline (Section 3) and apply to player. On **every enemy attack hit** (even if fully blocked by Block/Osty/Buffer), fire **`onTakeDamage`** relics (e.g., *Bronze Scales*), player `Thorns`, and `Flame Barrier`. Stop if player or attacker dies.
   - `status`: apply debuff to player (blocked by `Artifact`; if `Vulnerable` is applied during this Enemy Turn, flag `vulnerableJustApplied = true` so it is NOT immediately decremented at the end of this same round).
   - `selfStatus`: apply buff to enemy (e.g. `Strength`, `Thorns`).
4. Decrement **enemy** temporary debuffs by 1:
   - `Weak`, `Vulnerable`, `Frail` → `-1` each; restore temporary `gain_strength` (`Piercing Wail` / `Dark Shackles`).
5. Check enemy **`Doom`**: if `enemy.hp > 0 && enemy.statuses.doom >= enemy.hp`, execute the enemy immediately and fire `handleEnemyDeath`.
6. Advance enemy's intent pattern to the next intent.
7. Check combat end.

### Phase F: End of Round (Before Next Player Turn)
1. Decrement player `Vulnerable` by 1 — **unless** `vulnerableJustApplied` is true (in which case clear the flag without decrementing, ensuring `Vulnerable 1` applied by an enemy lasts through the enemy's *next* attack!).
2. Begin next Player Turn (Phase B).

---

## 3. Canonical Damage & Block Pipelines

### Player Attack Damage → Enemy (`previewCardDamage`)
1. `dmg = baseDamage + (player.strength * strengthMult)`
2. `+ player.accuracy` *(if `isShiv`)* + `computeArcanaBonus(attributes)` *(if `scaleArcana`)*
3. `× 3` if `stance === 'divinity'`, else `× 2` if `stance === 'wrath'` (floored)
4. `× 0.75` (floored) if `player.weak > 0`
5. `× 1.5` (floored) if `target.vulnerable > 0`
6. Clamp `max(0, dmg)`
7. Subtract from `target.block` (unless `ignoreBlock`), clamp remaining HP loss to `200 - heartDamageThisTurn` for `boss_corrupt_heart`, then subtract remainder from `target.hp`.
8. Trigger `talk_to_the_hand` Block and enemy `thorns` retaliation on Attack hits (even if blocked).

### Enemy Attack Damage → Player (`previewEnemyIntentDamage`)
1. `dmg = intent.damage + enemy.strength`
2. `× 0.75` (floored) if `enemy.weak > 0`
3. `× 2` (floored) if `player.stance === 'wrath'` *(skipped for Thorns & Burn)*
4. `× 1.5` (floored) if `player.vulnerable > 0` *(skipped for Thorns & Burn)*
5. If `player.intangible > 0 && dmg > 1`, clamp `dmg = 1`
6. Clamp `max(0, dmg)`
7. Subtract from `player.block`, then from Necrobinder's `ostyHp` (`bone_armor`), then check `Buffer` (cancels 1 HP loss), then subtract remainder from `player.hp`.
8. If unblocked attack HP loss > 0: strip `1 Plated Armor` *(skipped for Status DoTs, Thorns & Burn)*.
9. On **all enemy attacks** (even if fully blocked; skipped for Status DoTs, Thorns & Burn): trigger `onTakeDamage` relics, `player.thorns`, and `flame_barrier`.

### Player Card Block (`previewCardBlock`)
1. `blk = baseBlock + computeCardBlockBonus(attributes) + player.dexterity`
2. `× 0.75` (floored) if `player.frail > 0`
3. Clamp `max(0, blk)`

---

## 4. Status Expiration Summary Table

| Status | Owner | Ticks / Applies When | Decrements When |
|---|---|---|---|
| `Weak` | Player | Player deals attack damage (-25%) | End of Player Turn (Phase D) |
| `Frail` | Player | Player gains Block from cards (-25%) | End of Player Turn (Phase D) |
| `Vulnerable` | Player | Enemy deals attack damage (+50%) | End of Round (Phase F), skipped if applied during same Enemy Turn |
| `Weak` | Enemy | Enemy deals attack damage (-25%) | End of that Enemy's Turn (Phase E) |
| `Vulnerable` | Enemy | Player deals attack damage (+50%) | End of that Enemy's Turn (Phase E) |
| `Poison` | Either | Start of owner's turn (HP loss, ignores Block) | `-1` after ticking |
| `Bleed` | Either | Start of owner's turn (HP loss, ignores Block) | `-ceil(stacks/2)` after ticking |
| `Doom` | Either | Checked at end of owner's turn (Phase D for Player, Phase E for Enemy): if `Doom >= remaining HP` → instant execution | Never decays |
| `Strength` / `Dexterity` / `Focus` | Either | Persistent for combat (negative applications blocked by `Artifact`) | Never decays (unless `Flex`/`Bias`/`Wraith Form`) |
| `Artifact` | Either | Negates next debuff or negative stat loss (`Strength`/`Dexterity`/`Focus`/`Fasting`/`Choked`) | `-1` when triggered |
| `Intangible` | Player | Clamps incoming attack/Thorns damage > 1 down to 1 (reflected in intent preview) | `-1` at Start of Turn 2+ |
| `Buffer` | Player | Prevents next unblocked HP loss completely | `-1` when triggered |
| `Osty` / `Bone Armor` | Player | Intercepts incoming attack damage after Block, before HP | Reduced by absorbed damage |
| `Thorns` | Either | Retaliates against every incoming Attack hit (no Wrath/Vuln scaling, no Thorns loop) | Never decays |
| `Choked` | Enemy | Loses X HP whenever player plays a card | Cleared at End of Player Turn (Phase D) |
