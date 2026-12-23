# Soulslay — Effect & Action Ordering Specification (`gen_effect_order.md`)

This document is the **single source of truth** for the exact execution order of combat phases, damage/block calculations, status expirations, relic hooks, and live UI previews in Soulslay. Every future card, relic, status, and enemy intent must conform to these rules so interactions stay predictable, bug-free, and Slay-the-Spire faithful.

---

## 1. Golden Rule: Single-Source-of-Truth Live Previews

**The UI must never display raw base numbers when modifiers are active.**
- **Enemy Intent Damage:** Displayed intent damage MUST be computed by the exact same `previewEnemyIntentDamage(combat, enemy)` function used during enemy attack execution. Applying `Weak`, gaining/removing `Vulnerable`, entering `Wrath`, or an enemy gaining `Strength` **immediately** updates the displayed intent number.
  - Visual cues:
    - Effective < Base (e.g. enemy is `Weak`): show reduced number in **teal/green** alongside struck-through base damage.
    - Effective > Base (e.g. `Strength`, `Vulnerable`, `Wrath`): show boosted number in **bright crimson**.
- **Player Hand Card Numbers:** Displayed damage and block values on cards in hand MUST be computed by `previewCardDamage(...)` and `previewCardBlock(...)`:
  - **Default (not pointed at any enemy):** Uses **ONLY player info** (`Strength`, `Arcana`, `Wrath`, `Weak`, `Endurance`, `Dexterity`, `Frail`) with `target = null`.
  - **Actively pointed at a specific enemy** (dragging targeting arrow over an enemy, or card selected + hovering an enemy): Dynamically includes that specific enemy's modifiers (e.g., `Vulnerable` ×1.5) and `☠ LETHAL` check.

---

## 2. Combat Lifecycle & Turn Phase Order

### Phase A: Battle Start (Once)
1. Initialize `maxEnergy` from `Focus` attribute (`3`, `+1` at Focus 10, `+2` at Focus 22).
2. Apply starting `Block` from `Endurance` attribute (`+1` per point).
3. Apply innate `Strength` from `Might` attribute (`+1` per 3 points).
4. Shuffle deck into `drawPile` with `Innate` cards placed on top.
5. Fire **`onBattleStart`** relics in equipped left-to-right order (e.g. *Ember Prism*, *Iron Bulwark*, *Blood Chalice*, *Serpent Idol*).
6. Begin Turn 1 (Phase B).

### Phase B: Start of Player Turn
1. Increment `turn` counter.
2. Reset `energy = maxEnergy` (note: Turn 1 `onBattleStart` bonus energy like *Ember Prism* is preserved on Turn 1).
3. Clear remaining `block` (skipped on Turn 1 so starting Block from Endurance / *Iron Bulwark* is preserved).
4. Reset per-turn counters (`attacksPlayedThisTurn = 0`, `cardsPlayedThisTurn = 0`).
5. Process player start-of-turn buffs:
   - `Ritual`: gain `+X Strength` (Turn 2+).
   - `Regen`: heal `X HP`, then decrement `Regen` by 1.
6. Process player start-of-turn DoTs (mitigated by **Ward** attribute, up to -60%):
   - `Poison`: take `Ward(poison)` HP loss (ignores Block), decrement `Poison` by 1.
   - `Bleed`: take `Ward(bleed)` HP loss (ignores Block), halve `Bleed` (`-ceil(bleed/2)`).
   - Check player defeat.
7. Draw hand: base `5` cards + `Insight` extra-draw roll (`+1` card if triggered).
8. Fire **`onTurnStart`** relics in equipped order (e.g. *Scholar's Lens* on Turn 1).

### Phase C: Playing a Card (Action Resolution)
1. Validate playability (`!unplayable`, `cost <= energy`, valid living target if `single_enemy`).
2. Deduct `energy`, remove card from `hand`, increment `cardsPlayedThisTurn` (and `attacksPlayedThisTurn` if Attack).
3. Apply stance card-play triggers (`Penance`: `+2 Block`).
4. Execute each `EffectStep` in the card's `effects` array **strictly in order** (stopping immediately if combat ends mid-card):
   - Each damage hit checks enemy `Doom >= remaining HP` immediately after HP loss, and fires `onEnemyKilled` if slain.
5. Move played card to `exhaustPile` (if `Power` or `Exhaust`) or `discardPile`.
6. Fire relics in order:
   1. **`onCardPlayed`**
   2. **`onAttackPlayed`** (if Attack) or **`onSkillPlayed`** (if Skill)
7. Check combat end (victory/defeat).

### Phase D: End of Player Turn
1. Process player end-of-turn buffs:
   - `Metallicize`: gain `+X Block`.
2. Resolve remaining cards in `hand`:
   - `Retain` cards remain in `hand`.
   - `Ethereal` cards move to `exhaustPile`.
   - All other cards move to `discardPile`.
3. Decrement **player-turn** temporary debuffs by 1:
   - `Weak` (affects player's attacks) → `-1`.
   - `Frail` (affects player's block cards) → `-1`.
   - *(Note: `Vulnerable` on the player does **NOT** decrement here — it affects incoming enemy attacks and decrements in Phase F!)*

### Phase E: Enemy Turn (Left-to-Right, Sequentially Paced per Living Enemy)
> **Pacing Rule:** The goal is for the player to clearly understand what happened — enemies resolve **one-by-one** in the UI with a readable beat (~560 ms) between each enemy's action (see [gen_ui.md](gen_ui.md#4-action-pacing--deliberate-delays)), while the underlying engine step functions remain pure and synchronous for deterministic testing.

For each living enemy in order:
1. Clear enemy's `block` from the previous round.
2. Process enemy start-of-turn DoTs (ignore Block):
   - `Poison`: deal `poison` HP loss, decrement `Poison` by 1. Check `Doom >= HP` and death.
   - `Bleed`: deal `bleed` HP loss, reduce `Bleed` by `ceil(bleed/2)`. Check `Doom >= HP` and death.
   - If enemy died from DoTs, skip its intent and fire `onEnemyKilled`.
3. Execute enemy's `currentIntent`:
   - `block`: enemy gains Block.
   - `damage` (× `hits`): for each hit, compute damage via the canonical Enemy Damage Pipeline (Section 3) and apply to player. If player takes unblocked HP damage, fire **`onTakeDamage`** relics and player `Thorns`. Stop if player dies.
   - `status`: apply debuff to player (if `Vulnerable` is applied during this Enemy Turn, flag `vulnerableJustApplied = true` so it is NOT immediately decremented at the end of this same round).
   - `selfStatus`: apply buff to enemy (e.g. `Strength`).
4. Decrement **enemy** temporary debuffs by 1:
   - `Weak`, `Vulnerable`, `Frail` → `-1` each.
5. Advance enemy's intent pattern to the next intent.
6. Check combat end.

### Phase F: End of Round (Before Next Player Turn)
1. Decrement player `Vulnerable` by 1 — **unless** `vulnerableJustApplied` is true (in which case clear the flag without decrementing, ensuring `Vulnerable 1` applied by an enemy lasts through the enemy's *next* attack!).
2. Begin next Player Turn (Phase B).

---

## 3. Canonical Damage & Block Pipelines

### Player Attack Damage → Enemy (`previewCardDamage`)
1. `dmg = baseDamage`
2. `+ player.strength`
3. `+ computeArcanaBonus(attributes)` *(only if `scaleArcana` is true)*
4. `× 2` (floored) if `stance === 'wrath'`
5. `× 0.75` (floored) if `player.weak > 0`
6. `× 1.5` (floored) if `target.vulnerable > 0`
7. Clamp `max(0, dmg)`
8. Subtract from `target.block` (unless `ignoreBlock`), then subtract remainder from `target.hp`.
9. Check `target.doom >= target.hp` → instant Doom execution.

### Enemy Attack Damage → Player (`previewEnemyIntentDamage`)
1. `dmg = intent.damage + enemy.strength`
2. `× 0.75` (floored) if `enemy.weak > 0`
3. `× 2` (floored) if `player.stance === 'wrath'`
4. `× 1.5` (floored) if `player.vulnerable > 0`
5. Clamp `max(0, dmg)`
6. Subtract from `player.block`, then subtract remainder from `player.hp`.
7. If unblocked HP loss > 0: trigger `onTakeDamage` relics and `player.thorns`.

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
| `Doom` | Enemy | Checked after every HP loss or Doom application (`Doom >= HP` → instant kill) | Never decays |
| `Strength` / `Dexterity` | Either | Persistent for combat | Never decays |
