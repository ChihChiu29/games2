# Soulslay

**Dark Souls × Slay the Spire** — a 100% offline, turn-based deckbuilding RPG with interconnected world exploration, Bonfire respawns, Souls-based attribute leveling, classic Dark Souls Corpse-Run Bloodstains, and equip-limited duplicate-upgradeable Relics.

## Quick Start (Play Prototype in Browser)

```bash
cd soulslay/src
npm install
npm run dev
```

Open the local URL shown by Vite in your browser (16:9 landscape).

## Build & Verify (Tests + Offline Android APK)

```bash
cd soulslay
./build.sh            # Runs Vitest, builds web bundle, syncs Capacitor, builds & verifies release/soulslay_<VERSION>.apk
./build.sh --web-only # Runs Vitest + Vite web build only
```

## Architecture

- `src/engine/` — Pure TypeScript headless game engine (zero DOM/React dependencies): seeded PRNG, combat resolver, all 8 attributes, relic equip/merge system, hybrid world map generator, bonfire/corpse-run state machine, and versioned save serialization.
- `src/data/` — Declarative content registries (`classes.ts`, `cards.ts`, `relics.ts`, `enemies.ts`, `events.ts`, `registry.ts`) built to scale from the v0.1.0 vertical slice to 500+ cards without engine rewrites.
- `src/ui/` — Landscape 16:9 React + SVG + HTML5 Canvas UI with procedural Web Audio SFX.
- `src/tests/` — Vitest unit & integration test suite.

## Changelog

### v0.1.3 (Hand Overflow Fix)
- Fixed combat hand left-edge clipping with 6+ cards (e.g. `Insight +1 Draw!`) on 854×480 screens using `justify-content: safe center` and compact card spacing when holding 6+ cards.

### v0.1.2 (Effect Ordering & Live Previews)
- Added [docs/gen_effect_order.md](docs/gen_effect_order.md) documenting the canonical turn-phase, damage/block pipeline, status expiration, relic hook, and live-preview rules.
- Enemy intents now compute and display live effective incoming damage (`previewEnemyIntentDamage`) immediately when `Weak`, `Strength`, `Vulnerable`, or `Wrath` change, with struck-through base damage and color cues.
- Hand cards now show live effective damage/block values in combat.
- Fixed player `Vulnerable` expiration timing (now expires at end of round after enemies attack, with `justApplied` protection so `Vulnerable 1` from an enemy actually boosts its next attack).
- Fixed Turn 1 `onBattleStart` bonus energy (e.g. *Ember Prism*) being overwritten on Turn 1 start.

### v0.1.1 (QA Polish)
- Moved floating toast notifications to bottom-center so they never overlap Bonfire navigation tabs.
- Added top clearance on the combat hand container so hovered/selected cards never clip their Energy cost orb.
- Fixed contrast on monochrome Unicode icons (`⚔`, `🛡`, `☠`, `☣`) in dark card frames and the SVG World Map.
- Added inline SVG favicon to eliminate 404 `/favicon.ico` console errors.
- Wired `VERSION` into Android `versionName`, prevented button text wrapping on compact 854×480 layouts, and removed leftover `.idsig` files from `release/`.

### v0.1.0 (Playable Vertical-Slice Prototype)
- Pure TypeScript extensible game engine with deterministic seeded RNG and versioned autosave.
- 2 starting classes (*Ashen Knight*, *Hollow Thief*) and all 8 functional attributes (*Vitality, Endurance, Might, Arcana, Insight, Focus, Ward, Luck*).
- 30 representative dark-fantasy cards exercising Attacks, Block, Poison, Bleed, Doom, Stances (Wrath/Calm/Penance), Exhaust, Draw/Energy, multi-upgrade (*Searing Greatsword* up to +5), and Curses.
- 10 duplicate-upgradeable Relics (Lv.1 → Lv.5) with Stockpile/Equipped limits, dismantling, and Boss Relic Pouch (`+1` Equip Slot).
- 2 interconnected biomes (*Ashen Outskirts* & *Sunken Crypt*) with 2 Bonfires, Fast Travel, respawnable Minions, Elite Mini-Boss with unlockable shortcut, Region Boss (*The Ashen Warden*), Shop, Shrine Events, Classic Corpse-Run Bloodstains, and New Game+.
- Landscape 16:9 UI with drifting Ember Canvas, interactive SVG parchment map, Web Audio SFX, and 100% offline Android APK packaging via Capacitor.
