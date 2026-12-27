# DCSS Chaos Edition — Modding Principles

Base version: **Dungeon Crawl Stone Soup 0.34.1**

## Core Philosophy: Wild Potential, Driven Purely by Luck

> **Things can go WILD, and VERY POWERFUL spells or equipment can appear — but ONLY BY LUCK.**

We deliberately avoid flattening the game into "everything is overpowered." If every dagger is +15 and every spell wipes the screen, loot stops mattering and tactical decisions vanish. Instead, we keep the **baseline grounded** (~70–75% of drops and spells stay near-vanilla) while stretching the **right-hand tail of the RNG curve** into truly wild territory. Finding a mythic 8-modifier ring in a shop or discovering that *Magic Dart* rolled *Echo + Chain Fireball* in this run should feel like hitting the lottery.

---

## Pillar 1: Core QoL & Pacing Baseline

All baseline tweaks are enabled by default and designed to keep momentum high and let you experiment boldly:

1. **+10,000 Initial Gold**
   - Shops become immediately meaningful from D:1, pairing directly with the high-variance equipment lottery.
2. **1/3 MP Cost (Rounded Down)**
   - Spell MP cost is `floor(base_cost / 3)`.
   - **Level 1 & Level 2 spells cost 0 MP**, making early caster play snappy while higher-tier spells still require mana management.
   - Reflected consistently in both the UI (`spell_mana()`) and actual mana deduction.
3. **1/5 Armour Burden (Both Spellcasting & EV)**
   - Both `player_armour_shield_spell_penalty()` and `adjusted_body_armour_penalty()` (EV/dodge penalty) are reduced to `1/5` of vanilla, encouraging wild battle-mage and heavy-armour hybrid builds.
4. **Auto-Save on Exit & Resumable on Death**
   - Dying does **not** unlink/delete your save file (`you.save->abort()` instead of `you.save->unlink()`).
   - Safe checkpoint autosaves are preserved across floor transitions and exits, so after dying you can immediately reload and continue from your last living checkpoint.

---

## Pillar 2: High-Variance "Loot Lottery" Equipment

Applies to **weapons, armour, shields, rings, and amulets** (both dungeon drops and shop stock):

- **Heavy-Tailed Distribution (Luck-Gated):**
  - **~74% Normal:** Standard vanilla generation — keeps the baseline familiar and makes rare hits stand out.
  - **~18% Chaos-Forged (Tier 1):** Wider enchantment spread (including occasional quirky trade-offs) and increased chance to upgrade into a random artefact with **2–5 random properties**.
  - **~6% Jackpot (Tier 2):** High enchantment ceilings (weapons up to `+10..+16`, armour up to `+6..+11`) and artefacts rolling **4–7 random properties** with expanded stat/Slay/AC/EV ceilings.
  - **~2% Mythic Lottery (Tier 3):** Truly wild god-rolls — weapons up to `+15..+22`, armour up to `+10..+15`, and **rings, amulets, weapons, and armour** rolling **6–10 random properties** (e.g., `+8` stacked modifiers, huge stat/slay/AC/EV rolls, rare brands/resistances/evokables).
- **Shops Included:** Because shop generation runs through the same item creation pipeline, browsing shops with your 10,000 starting gold is a genuine treasure hunt.

---

## Pillar 3: Per-Run Randomized Spell Modifiers & Chain Side-Effects

To make every mage run feel unique, every spell in the game rolls a deterministic **Chaos Profile** derived from **`(you.game_seed, spell_type)`**:

- **Zero Save-Format Breakage:** Because profiles are deterministically seeded by `you.game_seed`, they require no save-file schema changes, stay 100% identical across save/load/resume, and are completely different on every new run.
- **Full Transparency:** Rolled modifiers are displayed directly in the spell's description (`describe_spell`), so you can inspect spells in your library or shops before memorizing them.
- **Heavy-Tailed Luck Curve:**
  - **~45% Standard / Light:** 0–1 modest modifier.
  - **~35% Notable:** 1–2 impactful modifiers.
  - **~15% Wild:** 2–3 strong modifiers.
  - **~5% Mythic:** 3–4 wild modifiers (potentially run-defining!).
- **Modifier Pool:**
  - **Power Multiplier:** `0.8x` to `2.5x` (rare `3.0x–4.0x` *Overcharged*).
  - **MP Cost Adjustment:** `-1` to `-2` MP (rare *Free / 0 MP*), or `+1 MP` paired with a big power spike.
  - **Range Boost:** `+1` to `+3` LOS range (*Sniper*).
  - **Ease (Failure Rate):** `-1` to `-4` effective spell level (*Effortless* — cast high-tier spells earlier).
  - **Side-Effect Chain Triggers:**
    - **Chain Spell #2:** `15%–60%` (rare `100%`) chance on cast to automatically trigger a **second random spell** at no extra MP cost (selected per-run from a curated combat/utility pool).
    - **Chain Spell #3 (Rare Jackpot):** A small chance for a spell to roll a **third chained spell** trigger on cast!
    - Recursion guard ensures chained side-effect spells never cause infinite loops.
  - **Special Cast Procs:** *Echo* (chance to double-cast the spell itself), *Vampiric* (small HP heal on cast), *Silent* (0 noise).

---

## Engineering & Portability Rules

1. **Isolated Chaos Module:** Keep all RNG curves, spell-modifier logic, and loot-lottery helpers cleanly encapsulated in dedicated files (`chaos_mod.h` / `chaos_mod.cc`) with minimal, surgical call-site hooks in upstream DCSS files (`player.cc`, `end.cc`, `spl-cast.cc`, `spl-util.cc`, `describe-spells.cc`, `makeitem.cc`, `artefact.cc`).
2. **Planned Configurability:** Keep Chaos knobs centralized in `chaos-mod.cc` so future versions can expose `init.txt` toggles cleanly without touching upstream call sites.
3. **Cross-Platform First:** All Chaos code uses standard C++17 (no OS-specific APIs) so Linux, Windows (MinGW-w64), Android (NDK/Gradle), and macOS builds stay in sync.
4. **Reproducible Builds:** `dcss/build.sh` builds and packages final artifacts into `dcss/release/` (`*.zip` for Windows, `*.apk` for Android).
