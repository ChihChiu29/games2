# Soulslay — Full Development Plan

> **Concept:** *Dark Souls × Slay the Spire* — turn-based deckbuilding combat fused with interconnected world exploration, bonfire respawns, souls-based attribute leveling, corpse-run recovery, equip-limited upgradeable relics, and New Game+ progression.

---

## 1. Locked-In Design & Technical Decisions

| Pillar | Decision |
|---|---|
| **Death Penalty** | **Classic Dark Souls Corpse-Run:** On defeat, unspent Souls drop as a *Bloodstain* at the death node, the player respawns at the last lit Bonfire with full HP, and all regular Minion nodes respawn. Reaching/clearing the death node recovers the Souls; dying again before recovery permanently replaces the old Bloodstain. |
| **Card / Deck Model** | **StS-Style Live Deck:** Rewarded/purchased cards enter your active deck immediately. Cards can be upgraded (mostly once, with explicit multi-upgrade exceptions) and trimmed/purified at Bonfires or Shops using Souls. |
| **Relic Equipment** | **Stockpile (`X`) + Equipped (`Y`):** Carry up to `X` relics in your satchel and equip up to `Y` active relics at a Bonfire. `Y` expands through Boss trophies and key milestones. Relics upgrade **only** by merging duplicate drops (Lv.1 → Lv.5+ with scaling breakpoints). |
| **World Map** | **Hybrid Interconnected World:** Hand-crafted Dark Souls-style macro-world of interconnected biomes, locked gates, and unlockable one-way shortcuts, paired with procedural node layouts inside each biome per run seed + an endless **NG+ loop**. |
| **Card Pool & Theme** | **Dark-Fantasy Re-Themed StS1/StS2 Archetypes (Phased):** Unified mixed card pool (like StS Diverse + Colorless) with cohesive grimdark naming/flavor. **v1 target: 150–200 core cards** covering all major archetypes, built on a data-driven engine designed to scale cleanly to **500+ cards**. |
| **Tech Stack** | **Pure TypeScript Headless Engine + React/SVG/Canvas UI + Capacitor (100% Offline Android APK):** Zero-dependency `src/engine/` for deterministic simulation & fast unit testing; responsive web UI + Canvas VFX; packaged offline for Android via Capacitor (with Web/Desktop export for free). |
| **Orientation & Art** | **Landscape 16:9** (responsive to wider Android aspect ratios like 19.5:9 / 20:9). Cohesive custom-created **"Ashen Ink & Ember"** dark-fantasy visual and audio assets. |

---

## 2. Playable Prototype Strategy (Vertical Slice on the Final Engine)

> **Core Rule:** Build a **playable prototype first** on top of the **final, extensible game engine**—no throwaway prototype code. Once you playtest the prototype and sign off on the feel, all remaining work (hundreds of cards, 50+ relics, 6 biomes, art & audio) is **pure content addition with zero engine rewrites**.

### What's Playable in the Prototype (v0.1.0)
- **Full Core Loop End-to-End:** Title → Class Select → Interconnected Map → Card Combat → Loot Drops & Souls → Bonfire Hub (Rest, Level Up, Equip/Merge Relics, Upgrade/Purify Cards, Fast Travel) → Death & Corpse-Run Bloodstain → Mini-Boss & Boss → Shortcut Unlock.
- **2 Starting Classes:** *Ashen Knight* (Might/Block) and *Hollow Thief* (Poison/Insight/Luck) so you can immediately feel attribute & deck differences.
- **All 8 Attributes Live:** Vitality, Endurance, Might, Arcana, Insight, Focus (rare +Energy), Ward, and Luck—wired into combat math, draw chance, status resistance, and drop rates.
- **~30 Representative Cards (exercising every engine primitive):** Attacks, Blocks, AoE, Strength/Might scaling, Poison, Doom, Exhaust, Scry/Draw, 0-cost combo daggers, Stance switch, 1 multi-upgrade card, 1 Curse, and 1 Status.
- **~10 Upgradeable Relics:** Covering Starter, Common, Rare, and Boss tiers—including duplicate-merge leveling (Lv.1 → Lv.5), Stockpile (`X`) vs. Equipped (`Y`) management at Bonfires, dismantling for Souls, and a Boss Relic Pouch (`Y + 1`).
- **2 Interconnected Biomes (12–14 nodes):** *Ashen Outskirts* → *Sunken Crypt* with 2 Bonfires, respawnable Minion nodes, 1 one-time Mini-Boss, 1 Region Boss, 1 Merchant Shop, 1 one-time Event, and 1 unlockable loop-back shortcut.
- **Playable Landscape 16:9 UI (Web + Offline Android APK):** Clean grimdark styling, drag/tap-to-target card play, enemy intents, keyword tooltips, interactive SVG map with Bloodstain marker, and autosave—playable immediately in browser or on Android.

### Zero-Rewrite Extensibility Guarantees
1. **Declarative Composable Effects:** Cards, Relics, Enemy intents, and Events are defined as typed data (`src/data/`) composed from reusable `EffectStep` primitives (`dealDamage`, `gainBlock`, `applyStatus`, `drawCards`, `gainEnergy`, `exhaust`, `channelSigil`, `setStance`, etc.) and standardized `CombatHook` events (`onBattleStart`, `onTurnStart`, `onCardPlayed`, `onCalculateDamage`, `onEnemyKilled`, etc.). Adding 400+ new cards later requires zero combat-engine changes.
2. **Generic Data-Driven UI:** Card frames, upgrade diffs (`+`), relic level badges, status icons, and keyword tooltips render dynamically from the data registries—new content automatically appears in UI, Shop, Deck Viewer, and Bonfire Forge without UI rewrites.
3. **Versioned Save Schema:** `GameState` is plain serializable JSON with a `saveVersion` field so content expansions never corrupt saves.
4. **Feedback Checkpoint:** After v0.1.0 is playable, you playtest and give feedback on combat pacing, UI ergonomics, leveling feel, and corpse-run tuning *before* we scale up content.

---

## 3. Content Expansion Specs (Post-Prototype / `docs/gen_*.md`)

As we scale beyond the prototype, the 5 specification documents from `idea.md` inside `soulslay/docs/` will serve as the content blueprint:

1. **[`gen_game_mechnism.md`](docs/gen_game_mechnism.md) — Core Game Mechanics**
   - Turn structure, energy, draw/discard/exhaust piles, hand limit, reshuffle rules.
   - Canonical effect/action ordering & single-source-of-truth preview rules are detailed in **[`gen_effect_order.md`](docs/gen_effect_order.md)**.
   - UI architecture, strict z-index layering (cards always on top of enemies), and action pacing/delays are detailed in **[`gen_ui.md`](docs/gen_ui.md)**.
   - Deterministic Action Queue & Damage Pipeline (base damage → Strength/Might → Weak → Vulnerable → Block → Attribute Resistances → Thorns/Retaliation).
   - Full Status Effect & Debuff catalog (Poison, Bleed, Doom, Burn, Frost/Barrier, Weak, Vulnerable, Frail, Stances, Orbs/Sigils, Curses).
   - Bonfire loop (Rest, Level Up, Fast Travel, Equip/Merge Relics, Upgrade/Purify Cards, Kindling/Flasks).
   - Corpse-Run Bloodstain rules, Minion respawn vs. one-time Elite/Boss/Event/Treasure persistence.
   - Loot drop tables (Souls, Card drop chance scaled by Luck, Relic drop chance, Shop pricing) and NG+ scaling rules.

2. **[`gen_player.md`](docs/gen_player.md) — Attributes, Leveling & Starting Classes**
   - Full Attribute system with soft-caps, diminishing returns, and Souls cost curve:
     - **Vitality** (Max HP, small passive heal on rest/victory)
     - **Endurance** (Starting Block / defense scaling, Frail resistance, max hand/stamina perks)
     - **Might** (Attack damage bonus / innate Strength thresholds)
     - **Arcana** (Skill/Spell/Orb/Status potency & elemental scaling)
     - **Insight** (Chance to draw +1 extra card at turn start, scry/card-selection bonuses)
     - **Focus** (Controls starting Energy — **very hard to increase**, gated by steep milestone thresholds & high soul investment)
     - **Ward** (Damage reduction against status/special types: Doom, Poison, Bleed, Curse damage)
     - **Luck** (Minion card & relic drop rates, rare rarity weights, crit/bonus soul drops)
   - **6 Starting Classes** (Dark Souls style — only sets starting attributes, starter deck, and starter relic; any class can build into any archetype):
     1. *Ashen Knight* (balanced Vitality/Might/Block)
     2. *Cinder Mage* (Arcana/Sigils/Burn & Frost)
     3. *Hollow Thief* (Insight/Luck/Shivs & Poison)
     4. *Oathbound Paladin* (Ward/Stances/Retaliation)
     5. *Grave Caller* (Doom/Exhaust/Self-sacrifice)
     6. *Deprived* (low base stats, extra starting Souls, pure blank slate)

3. **[`gen_cards.md`](docs/gen_cards.md) — Card Architecture & v1 Catalog (150–200 Cards)**
   - Unified declarative card schema (ID, name, type, rarity, cost, target, tags, effect pipeline, upgrade delta, multi-upgrade rules).
   - v1 pool covering diverse mixed archetypes inspired by StS1 & StS2:
     - **Vanguard / Iron** (Strike, Block/Barricade, Strength scaling, Self-damage/Blood)
     - **Shadow / Venom** (Poison stacks, 0-cost daggers/combo, Discard synergy, Weak)
     - **Arcane / Sigil** (Channeling Frost/Ember/Lightning/Dark sigils, Evoke, Power scaling)
     - **Oath / Stance** (Wrath/Calm/Penance stances, Scry, Retain, Mantra/Divinity)
     - **Blight / Doom** (Doom countdowns, Exhaust-matters, Soul-harvesting, Cursed power)
     - **Colorless / Universal** (Utility, Draw, Energy manipulation, Multi-upgrade scaling cards)
     - **Curses & Statuses** (Hollowing, Wound, Burn, Dazed, Rot)

4. **[`gen_relics.md`](docs/gen_relics.md) — Equip-Limited & Duplicate-Upgradeable Relics (50+ Relics)**
   - Stockpile cap (`X = 24` expandable) vs. Equipped cap (`Y = 3` starting, expandable to `8` via Boss Relic Pouches & milestones).
   - Duplicate merge system: picking up an owned relic increments its copy count (`copies++`) and levels it up at defined thresholds (e.g., Lv.1 at 1 copy, Lv.2 at 2, Lv.3 at 4, Lv.4 at 7, Lv.5 at 11 — exact curve tuned in `gen_relics.md`), scaling its effect (e.g. *"+1 starting energy at Lv.1, +2 at Lv.5"*).
   - Excess unequipped relics can be dismantled into Souls at a Bonfire.
   - 50+ relics across Starter, Common, Uncommon, Rare, and Boss tiers.

5. **[`gen_map.md`](docs/gen_map.md) — Hybrid Interconnected World & Seed Generator**
   - Hand-crafted macro-world of **6 interconnected biomes** with Souls-like verticality, locked gates, and unlockable loop-back shortcuts:
     1. *Ashen Outskirts* (starting hub & first Bonfire)
     2. *Sunken Crypt* (undead, Doom & Exhaust themes)
     3. *Blighted Mire* (Poison, Bleed & swamp hazards — shortcut back to Outskirts)
     4. *Iron Cathedral* (Armored knights, Stances & Holy Ward — shortcut to Crypt)
     5. *Cinder Spire* (Arcane/Burn elites, high-tier Merchant)
     6. *Abyssal Throne* (Final Boss gauntlet → triggers optional **NG+**)
   - Procedural intra-biome node generator (seeded graph guaranteeing reachability, bonfire pacing, optional side-branches for treasure/elites, and no soft-locks).
   - Fast travel between any two lit Bonfires.

---

## 4. Technical Architecture & Project Layout

Following repository conventions (`AGENTS.md`):

```text
soulslay/
├── VERSION                      # Semantic version (e.g., 0.1.0), wired into APK & UI
├── build.sh                     # Runs tests, builds web bundle, syncs & builds signed APK -> release/
├── README.md                    # Usage, controls, changelog, architecture notes
├── idea.md                      # Original user concept
├── gen_full_plan.md             # This master plan
├── docs/
│   ├── gen_game_mechnism.md
│   ├── gen_player.md
│   ├── gen_cards.md
│   ├── gen_relics.md
│   └── gen_map.md
├── release/                     # Final built APK(s) only (untracked by git per .gitignore)
└── src/
    ├── package.json
    ├── vite.config.ts
    ├── capacitor.config.ts
    ├── tsconfig.json
    ├── assets/                  # Cohesive dark-fantasy art, SVG icons, WebP sprites, SFX
    ├── engine/                  # 100% pure TypeScript headless game engine (ZERO React/DOM)
    │   ├── rng.ts               # Deterministic seeded PRNG (Mulberry32 / Xoshiro128**)
    │   ├── types.ts             # Immutable GameState, CombatState, CardInstance, RelicInstance
    │   ├── actions.ts           # StS-style Action Queue resolver
    │   ├── combat.ts            # Turn loop, damage pipeline, status hooks, enemy AI
    │   ├── attributes.ts        # Leveling curve, soft-caps, stat derivations
    │   ├── relics.ts            # Equip/stockpile management, duplicate-merge & hook dispatch
    │   ├── mapGen.ts            # Hybrid macro-graph + procedural biome node generator
    │   ├── bonfire.ts           # Rest, respawn, corpse-run bloodstain, upgrade/purify, travel
    │   ├── loot.ts              # Souls, Luck-scaled card/relic drops, shop inventory
    │   └── save.ts              # Versioned JSON serialization & migration
    ├── data/                    # Declarative content registries (scales to 500+ cards)
    │   ├── classes.ts
    │   ├── cards/               # Modular by archetype (vanguard, shadow, arcane, oath, blight, colorless)
    │   ├── relics.ts
    │   ├── enemies.ts
    │   ├── events.ts
    │   └── biomes.ts
    ├── ui/                      # React + CSS + SVG + Canvas 16:9 landscape interface
    │   ├── App.tsx
    │   ├── theme/               # Dark-fantasy CSS variables, typography, frame styles
    │   ├── combat/              # CombatView, HandFan, CardComponent, EnemyStage, IntentBadge, VfxCanvas
    │   ├── map/                 # WorldMapSVG (pan/zoom, fog of war, shortcuts, bloodstain marker)
    │   ├── bonfire/             # BonfireHub, LevelUpPanel, RelicSatchel, CardForge, FastTravel
    │   ├── overlays/            # ShopModal, EventModal, RewardModal, DeckViewer, PauseMenu
    │   └── audio/               # Web Audio API SFX & subtle dark ambient generator
    ├── tests/                   # Vitest unit, integration, and 1000-seed simulation soak tests
    ├── e2e/                     # Playwright automated visual & gameplay verification (Linux)
    └── android/                 # Capacitor Android project (100% offline, landscape, immersive)
```

### Key Architectural Principles
- **Strict Engine/UI Separation:** Every game rule lives in `src/engine/`. The UI only dispatches typed intents (`PLAY_CARD`, `END_TURN`, `MOVE_TO_NODE`, `REST_AT_BONFIRE`, `LEVEL_UP_ATTR`, `EQUIP_RELIC`, etc.) and renders the resulting `GameState`.
- **Event-Hook Combat Pipeline:** Relics, Powers, and Statuses subscribe to standardized combat lifecycle hooks (`onBattleStart`, `onTurnStart`, `onCardDrawn`, `onCardPlayed`, `onCalculateDamage`, `onDamageTaken`, `onEnemyKilled`, `onTurnEnd`, `onBattleEnd`). This prevents spaghetti conditionals as the card pool grows from 150 to 500+.
- **100% Offline & Crash-Safe:** No network calls, no analytics, no `INTERNET` permission in `AndroidManifest.xml`. Autosaves atomically to local storage/Capacitor Preferences after every node transition, bonfire action, and combat turn.

---

## 5. Art Direction & Asset Creation Plan

Theme: **"Ashen Ink & Ember"** — cohesive grimdark hand-inked parchment & glowing ember aesthetic inspired by Dark Souls item art and gothic woodcuts.

### Visual Palette & Typography
- **Base Surfaces:** Obsidian charcoal (`#0E0C10`), weathered slate (`#1A1720`), aged parchment (`#D8CCB8`)
- **Accents:** Bonfire amber (`#E8872C`), dried crimson (`#9B2323`), soul teal (`#4ECDC4`), blight venom (`#59A94E`), arcane violet (`#8A5CF6`), upgraded gold (`#F2C14E`)
- **Typography:** Bundled offline gothic serif for headers/card titles + high-legibility humanist sans for card descriptions and damage numbers (readable on 6" phone screens in 16:9 landscape).

### Asset Production Strategy
1. **Generated Key Art & Sprites (WebP, unified art-style prompt):**
   - Title screen & Bonfire sanctuary background.
   - 6 Biome combat backdrops (Ashen Outskirts, Sunken Crypt, Blighted Mire, Iron Cathedral, Cinder Spire, Abyssal Throne).
   - 6 Starting Class portraits + player battle silhouettes/sprites.
   - Enemy & Boss sprites (distinct silhouettes per biome + imposing Boss artwork).
   - Card illustration set (cohesive dark-fantasy artwork shared intelligently or tailored per card/archetype so every card has crisp thematic art without bloating APK size).
2. **Custom Vector SVG & Procedural Canvas Graphics:**
   - Card frames (Attack / Skill / Power / Curse / Status) with rarity borders, energy orb, and animated gold shimmer for upgraded (`+`) cards.
   - 50+ cohesive Relic talisman icons, Status effect badges, Intent icons, and Attribute crests.
   - Interactive SVG World Map styled like an aged cartographer's parchment with glowing bonfire embers, dashed locked-gate routes, pulsing Bloodstain icon, and fog-of-war clouds.
   - HTML5 Canvas VFX layer: drifting bonfire embers, slash arcs, blood/poison/frost/lightning particle bursts, shield-block ripples, soul-orb absorption trails, and subtle camera shake on heavy hits.
3. **Offline Audio (Web Audio API):**
   - Procedural + lightweight bundled SFX: card rustle/snap, sword slash, shield clang, spell cast, enemy hit, bonfire crackle, soul pickup chime, level-up chord, boss entrance rumble, and "YOU DIED" low bell toll.
4. **APK Size Budget:** Target **< 35 MB** total offline APK using compressed WebP assets and SVG vectors.

---

## 6. UI/UX Design (Landscape 16:9 Mobile-First)

- **Top HUD Bar (compact, persistent):** HP bar, Souls counter (with Bloodstain indicator if active), Equipped Relics strip (tap for tooltip + level badge), Deck/Draw/Discard counts, Settings/Pause.
- **Combat Screen:**
  - Left: Player character + active buffs/stances/sigils + Energy orb + Draw pile.
  - Right: 1–4 Enemies with HP/Block bars, clear Intent icons + exact incoming damage numbers, and debuff badges.
  - Bottom: Fanned interactive hand with touch-friendly drag-to-target (or tap-to-select + tap-enemy), End Turn button, Discard/Exhaust piles.
  - Long-press or tap any card/status/relic for crisp keyword tooltips without cluttering the screen.
- **World Map Screen:**
  - Full-screen pannable/zoomable SVG parchment map showing current region + connected regions, lit/unlit bonfires, active vs. cleared minion nodes, one-time elites/bosses/events/shops, unlockable shortcuts, and Bloodstain marker.
  - One-tap node inspection card before committing to travel.
- **Bonfire Hub Screen:**
  - Atmospheric ember-lit overlay with tabbed actions: **Rest**, **Level Up** (attribute preview with before/after stats & soul cost), **Relics** (equip/unequip up to `Y`, view merge progress toward next level, dismantle excess), **Card Forge** (upgrade or purify/remove cards), and **Fast Travel**.

---

## 7. Phased Development Roadmap (Prototype-First)

| Milestone | Scope | Key Deliverables |
|---|---|---|
| **M1: Final Engine Core** | Pure TS headless engine: Action Queue, combat hooks, all 8 attributes, relic equip/merge, hybrid map gen, bonfire, corpse-run, save/load | `src/engine/*` + Vitest unit tests (zero throwaway code) |
| **M2: Playable Prototype (v0.1.0)** | Vertical-slice content (2 classes, ~30 cards, ~10 relics, 2 biomes, shop, event, boss) + complete Landscape 16:9 playable UI + offline Android APK | Playable web build + `release/soulslay_0.1.0.apk` → **User Playtest & Feedback Checkpoint** |
| **M3: Prototype Tuning & Design Docs** | Incorporate your playtest feedback into the engine/UI, and lock in the full `docs/gen_*.md` content specs | Tuned engine + `docs/gen_game_mechnism.md`, `gen_player.md`, `gen_cards.md`, `gen_relics.md`, `gen_map.md` |
| **M4: Full v1 Content Pack** | Pure data expansion: all 6 classes, 150–200 dark-fantasy cards, 50+ upgradeable relics, 6 biomes, bosses, 15+ events, NG+ loop | `src/data/*` + content-coverage tests (zero engine rewrite) |
| **M5: Full Art, VFX & Audio** | Replace prototype placeholders with cohesive "Ashen Ink & Ember" generated WebP art, SVG icons, Canvas VFX, Web Audio SFX | `src/assets/*`, `VfxCanvas`, `audio/` |
| **M6: Release Hardening & QA Loop** | 1000-seed headless simulation soak tests + independent subagent Playwright visual playtesting + signed Android APK verification | Fix-and-retest loop until zero issues; `zipalign` + `apksigner` verified release APK |

---

## 8. Verification & Quality Gates

1. **Automated Engine Tests (Vitest):**
   - Unit tests for every status effect, damage modifier, attribute soft-cap, relic merge level, and bloodstain edge case.
   - Content-coverage test that instantiates and plays every single card and triggers every relic hook without exceptions or `NaN`.
   - Headless soak test simulating 1,000 random seeds (map generation reachability, combat resolution, boss kills, NG+ transitions).
2. **Independent Subagent Visual Playtesting (Playwright on Linux):**
   - Boot the built app in headless Chromium at Android landscape viewports (`854×480`, `915×412` / 20:9, `1280×720`).
   - Visually inspect screenshots of Title, Class Select, World Map, Combat, Bonfire Hub, Level-Up, Relic Equip/Merge, Shop, and Corpse-Run recovery.
   - Verify no text overflow, readable touch targets, clean card drag/play, and working save/reload persistence.
3. **Android APK Verification:**
   - Confirm zero network permissions in `AndroidManifest.xml` (100% offline).
   - Verify `zipalign -c 4` and `apksigner verify --verbose` on `soulslay/release/soulslay_<VERSION>.apk`.
