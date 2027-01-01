# Soulslay

**Dark Souls × Slay the Spire** — a 100% offline, turn-based deckbuilding RPG with interconnected world exploration, Bonfire respawns, Souls-based attribute leveling, classic Dark Souls Corpse-Run Bloodstains, and equip-limited duplicate-upgradeable Relics.

## Quick Start (Play Prototype in Browser)

```bash
cd soulslay/src
npm install
npm run dev
```

Open the local URL shown by Vite in your browser (16:9 landscape).

## Build & Verify (Shell APK + GitHub OTA Content)

Soulslay uses **separate Shell APK (`VERSION`) and OTA Content (`CONTENT_VERSION`) versioning** (like `stepparty`):
- **Shell APK (`VERSION`, e.g. `1.0`):** Stable Android wrapper containing `OtaUpdater.java` + offline fallback copy of the game. Rarely needs reinstalling.
- **OTA Content (`CONTENT_VERSION`, e.g. `0.3.0`):** Game engine, cards, relics, UI, and art packaged into `ota/v1/soulslay_ota.zip` + `ota/v1/manifest.json` (SHA-256 verified) and auto-updated from GitHub when online (100% offline-playable at all times!).

```bash
cd soulslay
./scripts/build.sh --ota      # Fast content-only build: Vitest + Vite + ota/v1/ (no APK rebuild needed)
./scripts/build.sh            # Full build: Vitest + Vite + ota/v1/ + signed release/soulslay_shell_v<VERSION>.apk
./scripts/build.sh --web-only # Vitest + Vite web bundle only
```

## Architecture

- `src/engine/` — Pure TypeScript headless game engine (zero DOM/React dependencies): seeded PRNG, combat resolver, all 8 attributes, relic equip/merge system, hybrid world map generator, bonfire/corpse-run state machine, and versioned save serialization.
- `src/data/` — Declarative content registries (`classes.ts`, `cards.ts`, `relics.ts`, `enemies.ts`, `events.ts`, `registry.ts`) built to scale from the vertical slice to 500+ cards without engine rewrites.
- `src/ui/` — Landscape 16:9 Dark Paper Cardboard ("Dark Paper Mario") React + SVG + HTML5 Canvas UI with procedural Web Audio SFX.
- `src/android/.../OtaUpdater.java` — Offline-first GitHub OTA updater with SHA-256 verification and Zip-Slip protection.
- `docs/` — Design specs & audits: [gen_effect_order.md](gen_effect_order.md), [gen_ui.md](gen_ui.md), [ART_AUDIT.md](ART_AUDIT.md), [STS_FIDELITY_AUDIT.md](STS_FIDELITY_AUDIT.md).
- `scripts/` — Build & dev helper scripts (`build.sh`, `start_dev.sh`).
- `instructions/` — Project workflow pointers (see [../AGENTS.md](../AGENTS.md)).
- `ota/v1/` — Published GitHub OTA bundle (`soulslay_ota.zip` + `manifest.json`; kept at `soulslay/ota/v1/` for installed APK URL compatibility).

## Changelog

### Content v4.2.76 (Interactive Deck-Choice UI for All Relics & Events)
- **Single-Owner Pending Deck Choice System (`types.ts`, `relics.ts`, `game.ts`):**
  - Added `PendingDeckChoice` / `pendingDeckChoiceQueue` and `resolveDeckChoiceAction` so every relic or event that asks the player to choose cards from their deck opens an interactive picker instead of silently auto-picking.
  - Audited and wired **6 relics**: **Sealed Ember** (`bottled_flame`), **Sealed Spark** (`bottled_lightning`), **Sealed Gale** (`bottled_tornado`), **Broken Birdcage** (`empty_cage`, choose 0–2 cards to remove), **Astrolabe** (`astrolabe`, choose 3 non-Curse cards to Transform & Upgrade), and **Fossil Fang** (`archaic_tooth`, choose 1 Starter card to empower), across all acquisition paths (Reward, Shop, Event, Roadside Prop).
  - Audited and wired **9 `upgrade_random_card` events** (`ashen_shrine`, `neows_whisper`, `living_wall`, `shining_light`, `the_library`, `mind_bloom`, `winding_halls`, `bonfire_phantom`, `astral_orrery`) so players choose which card to upgrade (retaining the `+12 Max HP` fallback when no upgradeable cards exist).
- **Root `DeckChoiceModal` & Tooltip Polish (`OverlayScreens.tsx`, `App.tsx`, `TopHud.tsx`, `BonfireScreen.tsx`, `styles.css`):**
  - Added root `DeckChoiceModal` with single-select, multi-select (`1/2`, `2/2`, `3/3`), optional `Skip`, double-click confirm, and compact mobile-landscape (`844×390`) layout.
  - Appended `(Sealed: <CardName>)` to bottled relic tooltips in the Top HUD and Bonfire Reliquary.
  - Added `src/tests/deck_choice.test.ts` (5 unit tests covering all 6 relics, event upgrade, combat opening hand, and save/load round-trip).

### Content v4.2.75 (Progression Audit Round 2: Monotonic Boss/Minion Soul Scaling, Buffed Vaults & Region-Scaled Shops)
- **Monotonic Level-Scaled Combat Soul Payouts (`combat.ts`, `progression_overhaul.test.ts`):**
  - Added `getCombatSoulScale` so every combat encounter scales cleanly with the player's current +1 level Soul requirement and stays strictly ordered in every region: **Minion (`0.45×–0.85×`) < Dense Elite (`1.80×–3.05×`) < Soul-Bounty Elite (`2.5×–5.0×`) < Optional Boss (`3.5×–6.5×`) < Gatekeeper Boss (`4.5×–9.0×`) < Final Boss (`12.0×`)**.
  - Eliminated the late-game Boss Soul collapse where Regions III–VI Bosses previously paid `0.35×–0.6×` of a single level (5×–12× less than a nearby respawnable Bounty Elite).
- **Treasure Vaults, Event Fallbacks & Relic Dismantle (`game.ts`, `relics.ts`):**
  - Buffed one-time **Treasure Vaults** from `+5 Max HP` + `3×` Souls → **`+10 permanent Max HP`** + **`5×` current level-up Souls** (min `350`) so one-time vaults outshine repeatable Elites.
  - Buffed `upgrade_random_card` fully-forged fallback from `+6` → **`+12 permanent Max HP`** (matching `heal_full` shrine events).
  - Buffed **Relic Dismantle** (`getRelicDismantleSouls`) from `0.65×` → **`1.0×` current level-up Souls per copy** (min `65`).
- **Region-Scaled Merchant Economy & Late-Game Stock (`game.ts`):**
  - Scaled Merchant base prices gently by region (`1.0×` Region I → `2.75×` Region VI via `getShopRegionPriceMultiplier`) so late-game shops remain meaningful alongside scaled Soul income.
  - Upgraded late-region Merchant inventory: Regions III–VI curate at least 2 Uncommon/Rare class cards, and Regions IV–VI stock **3 Relics** (up from 2) with at least **1 guaranteed Rare Relic**.

### Content v4.2.74 (Progression Overhaul: Generous Heal/Soul Rewards & Respawnable Soul-Bounty Elites)
- **Bonfire-Aware Healing, Max-HP & Soul Relic Overhaul (`relics.ts`, `data/relics.ts`, `combat.ts`, `game.ts`):**
  - Replaced trivial flat-HP healing relics with immediate combat power + percentage-scaled sustain: **Ember Heart** (`+6 Block` start + `15% Max HP` min 12–48 heal), **Charred Heart** (`+2 Strength` start + `30% Max HP` min 24–78 heal), **Blood Vial** (`10–40` HP + `10–40` Block at combat start, always grants Block at full HP), **Traveler's Ration** (`35% Max HP` min 25–85 heal + `+12 Block` next combat when ≤50% HP), **Innkeeper's Chit** (`+4–15` permanent Max HP + `25% Max HP` heal on Merchant purchases), **Undying Plume** (`floor(deck/5)×3–14` Block at start + HP heal at end), **Pantograph** (triggers on **both Bosses & Elites**: `+35–125` HP, `+18 Block`, `+2 Strength`), and **Raven-Beak Urn** (`5–22` HP + Block per Power played).
  - Buffed flat Max HP pickup relics (**Strawberry** `+12`, **Pear** `+16`, **Lee's Waffle** `+18` + Full Heal) and **Thief Signet** kill payout (`+75%` of +1 level Souls at Lv.1, up to `+280%` at Lv.5).
- **Healing Cards, Soul Cards & One-Time Event Buffs (`types.ts`, `combat.ts`, `cards.ts`, `data/cards/*.ts`, `events.ts`, `game.ts`):**
  - Upgraded **Cinder Draught** (`20/30` HP + cleanse all debuffs via new `cleanse_debuffs` step), **Bind Wounds** (`10/15` HP + `6/9` Block), **Clockwork Mend** (`8/12` Block + `14/20` post-combat heal), and **Siphon** (`10/14` dmg + `8/12` heal).
  - Boosted level-scaled Soul cards (**Gilded Grasp** `2.5×/3.5× Lv`, **Wish / Souls** `3.0×/4.0× Lv`, **Royal Tribute** `2.0×/3.0× Lv`, **Soul Tithe / Harvest / Soul Rend** `1.5×/2.2× Lv`) and upgraded all 7 one-time `heal_full` Shrine/Fountain events from `+4` → **`+12 permanent Max HP & Full Heal`**.
- **Respawnable Soul-Bounty Elites (`types.ts`, `mapGen.ts`, `combat.ts`, `game.ts`, `WorldMapScreen.tsx`, `progression_overhaul.test.ts`):**
  - Marked all **7 handcrafted regional Elites** (`ex_hollow_spire` `2.5×`, `un_east_crossing` `3.0×`, `sc_high_spires` `3.5×`, `hg_chasm_rim` & `hg_maw_steps` `4.0×`, `bc_south_fissure` `4.5×`, `gl_shield_spear` `5.0×` of current level-up Souls) as **Respawnable Soul-Bounty Elites** (`respawnsOnRest: true`) that revive on Bonfire rest alongside fallen minions.
  - Balanced repeat-kill economy: first clear grants 100% Relic (+ Black Star); repeat clears grant full scaled Soul Bounty + Card choice + 20% bonus Relic chance.
  - Added crisp filter-free golden dashed **Soul-Bounty Rings** and `♻ SOUL BOUNTY (X× Lv)` labels on the World Map.

### Content v4.2.73 (World Map Boss "Key Locations" Overhaul, Arena Rings & Fog Landmark Silhouettes)
- **Key-Location Boss Placement & Spatial Invariants (`mapGen.ts`, `landmarks.ts`, `enemies.ts`, `world_map_layout.test.ts`):**
  - Repositioned all **19 bosses** onto unmistakable physical landmarks on the 5K Dark Cardboard Tabletop Continent (SW coastal cliff promontory, SE coastal peninsula, northern valley pass, deep forest clearing, river delta, north marsh archipelago, twin stratified mountain ridges, far-NE outer chasm ridge, volcanic caldera crater rim, southern volcanic peninsula, sea-bridge causeway, and the Region VI golden plateau).
  - Relocated **The Pale Matriarch** (`gl_sw_watch` → Region IV far-NE outer chasm ridge) and **Alchemical Vessel** (`gl_test_lab` → Region V far-SE volcanic crater rim) so Region VI holds strictly **2 monumental bosses** (**The Threshold Weaver** at the eastern bridgehead + **The Pulsing Core** at the western Grand Gilded Cathedral summit, `400px` apart).
  - Enforced hard automated spacing invariants (`world_map_layout.test.ts`): all 19 bosses walkable (`r=24`), mainland boss-to-boss spacing **`≥ 520px`** (`min 523.5px`), Region VI spacing **`≥ 380px`** (`400.5px`), opening journey buffer **`≥ 580px`** from `ex_bonfire_south`, pre-boss bonfire within `140–420px` of every Gatekeeper, boss courtyard sanctuary clearance raised `155px → 220px` for dense encounters (`≥ 140px` for roadside props), and full handcrafted graph connectivity.
- **1-to-1 Architectural Monuments, Crisp Arena Rings & Fog Silhouettes (`landmarks.ts`, `LandmarkStructure3D.tsx`, `WorldMapScreen.tsx`):**
  - Paired all 19 bosses 1-to-1 (`bossId` + `areaIndex`) with walkable architectural monuments (`watchtower`, `ruin_arch`, `aqueduct`, `monolith`, `citadel`, `cathedral`) framed cleanly behind each boss's feet.
  - Added crisp filter-free SVG **Boss Arena Dais Rings** distinguishing **Gatekeepers** (crimson dashed ring + seal diamonds), **Optional Lairs** (bronze ring), and **The Pulsing Core** (double gilded sanctum ring + diamonds) in both Gaming and Overview modes.
  - Added subtle **Fog-of-War Monument Silhouettes** (`opacity: 0.26`) for undiscovered boss landmarks inside entered regions, plus clean Region VI Sanctum Mist Barrier alignment in front of the Grand Cathedral.

### Content v4.2.72 (Precious One-Time Rewards, Staggered Multi-Hit Animations & Full Keyword Popups)
- **Full Card & Relic Keyword Popup Audit (`glossary.ts`, `TopHud.tsx`, `SpoilsStage.tsx`, `OverlayScreens.tsx`, `BonfireScreen.tsx`, `glossary_audit.test.ts`):**
  - Added complete keyword glossary definitions & matchers for all mechanics across all 244 cards and 131 relics — including **Buffer** ("Prevent the next X time(s) you would lose HP"), **Confused**, **Wrath / Calm / Divinity / Penance / Stance**, **Marrow / Bone Armor / Summon**, **Channel / Evoke / Lightning / Frost / Dark / Plasma / Orb**, **Stars**, **Sunforged Blade / Forge**, **Fatal**, **Miracle**, **Insight**, **Thrown Dagger**, **Wound / Burn / Dazed / Void**, and **Transform**.
  - Wired relic keyword popups everywhere relics appear: **Top HUD hover & tap-to-inspect**, **Reward/Chest/Event spoils hover**, **Shop relic hover**, **Bonfire Reliquary hover**, and **`InspectPopover`** (so touch/mobile players see full keyword definitions on tap).
- **Staggered Multi-Hit Attack Animations (`combatVfxTimeline.ts`, `CombatScreen.tsx`, `CombatVfxOverlay.tsx`, `audio.ts`, `App.tsx`, `styles.css`):** Multi-hit attacks like `3×4` (both player multi-hit cards such as Pummel / Twin Strike / Riddle with Holes / Whirlwind and enemy multi-hit intents) now resolve visually as **distinct staggered strikes** (`145ms` normal / `75ms` fast mode, auto-compressed for 6+ hit barrages):
  - **Per-hit attacker lunge & defender cardboard recoil** using alternating keyframe channels (`hit-shake` / `hit-shake-b`, `lunge-right` / `lunge-right-b`, `lunge-left` / `lunge-left-b`) so every single hit re-triggers cleanly.
  - **Alternating criss-cross paper-cut slash angles & layered active slashes** (`AttackVfxSvg` & `EnemyHitSlashSvg` `hitIndex` transforms) so consecutive strikes slice across the standee from distinct angles.
  - **Staggered, fanned-out floating damage numbers** (`--float-x` / `--float-y` jitter) so all 4 hits pop up in rhythm without overlapping into a single stack.
  - **Per-hit escalating Web Audio SFX** (`playSfx(kind, pitchScale)`) for crisp strike-by-strike rhythm, plus extended enemy-turn settle & lethal-hold pauses so all hits land before transitioning.
- **All 24 Interactive Roadside Props Upgraded (`landmarks.ts`, `game.ts`, `WorldMapScreen.tsx`):** Removed all cheap/farmable `+55..170 Souls`, minor HP heals, and temporary `+8..12 Block next battle` micro-rewards. Every one-time roadside discovery now grants a **permanent, non-farmable reward**:
  - **Permanent Attribute Points (`+1 Might / Vitality / Endurance / Focus / Insight / Arcana / Luck / Ward`)**
  - **Permanent Max HP (`+6` to `+12`, with full heal on Citadel Bastion Stones)**
  - **Free Card Upgrades (`upgrade_card`) & Deck Purify (`purify_card` — removes Curses or basic Strikes/Defends)**
  - **Upgraded Uncommon/Rare Class Cards (`gain_card`) & Hidden Relics (`gain_relic` behind Iron Gates & Kiln-Ash Cairn)**
  - **Braziers (`torch_post`):** Clear a wide `460–520px` Fog-of-War radius **plus** a permanent blessing (`+1 Insight`, `+6 Max HP`, `+1 Focus`, or Card Upgrades).
- **World Events & Treasure Chests (`events.ts`, `game.ts`):**
  - Event `heal_full` shrines now also grant **+4 permanent Max HP** so one-time shrines are always valuable even at full HP.
  - Event `upgrade_random_card` fallback (when deck is already fully forged) grants **+6 permanent Max HP** instead of `+60 Souls`.
  - One-time Treasure Chests now grant **+5 permanent Max HP** and generous level-scaled Souls (`3×` level-up cost, min `250`) alongside their Relic and Rare/Uncommon Card choice.
- **Relic Polish (`data/relics.ts`, `engine/relics.ts`, `game.ts`):**
  - **Porcelain Carp (`ceramic_fish`):** Upgraded from `+9 Souls` per card added to **permanent `+2/+3/+4/+5/+7 Max HP`** (and heal) whenever you add a card to your deck.
  - **Thief Signet (`thief_signet`):** Scales dynamically with player level (`+35% / 55% / 80% / 110% / 150%` of your `+1` level Souls per enemy slain), showing the live computed Soul value in tooltips.
- **Level-Scaled Soul Rewards on ALL Cards & Relics (`attributes.ts`, `cards.ts`, `combat.ts`, `relics.ts`, `CardView.tsx`, `CardInspectModal.tsx`):**
  - Added `getBaseLevelUpSouls` & `computeLevelScaledSouls` so every Soul-granting card and relic scales automatically with the player's current `+1` level Soul requirement (live-updated everywhere a card or relic is rendered — Combat, Shop, Rewards, Bonfire, Deck, and Inspect Modal):
    - **Gilded Grasp (`cl_hand_of_greed`):** If Fatal, gain **`1×` level-up Souls** (`1.25×` upgraded).
    - **Wish / Oath of Gold (`wa_wish` / `wish_souls`):** **`1.2×` level-up Souls** (`1.5×` upgraded).
    - **Royal Tribute (`rg_royal_tribute`):** **`0.8×` level-up Souls** (`1.1×` upgraded).
    - **Soul Tithe (`soul_tithe`):** **`0.6×` level-up Souls** (`0.9×` upgraded).
    - **Harvest (`nb_harvest`) & Soul Rend (`soul_rend`):** **`0.5×` level-up Souls** (`0.7×` / `0.75×` upgraded).
    - **Relic Dismantle & Duplicate Salvage:** Scales with player level (`0.65×` / `0.8×` / `1.0×` level-up Souls at Lv.2+).

### Content v4.2.71 (24 Interactive Roadside Cardboard Props — Trees, Iron Gates, Tombstones, Braziers, Cairns & Pines)
- **Every Roadside Standee Is Interactive (`landmarks.ts`, `game.ts`, `types.ts`):** Restored all 24 roadside cardboard standees (`ROADSIDE_INTERACTABLE_PROPS`: `tree_dead`, `iron_fence`, `tombstone`, `torch_post`, `boulder_cairn`, `pine_cluster`) across all 6 regions as bespoke one-time micro-interactions:
  - **Braziers (`torch_post`):** Light to push back a wide `440–480px` Fog-of-War radius and claim bonus Souls.
  - **Iron Gates, Trees, Cairns, Tombstones & Pines:** Pry, search, forage, or read epitaphs for Soul stashes (`+55` to `+170`), minor HP heals (`+10` to `+18`), or next-combat Block wards (`+8` to `+12`), persisted in `interactedPropIds` and reset on NG+.
- **Crisp 2.5D Tabletop Layering & Unified UX (`WorldMapScreen.tsx`, `LandmarkStructure3D.tsx`, `App.tsx`):** Rendered discovered roadside props in the Y-sorted 2.5D depth layer above `world-fog-overlay` with foot-fitted AI cardboard bases, soft AO ground shadows, leaf-level opacity (`0.44` once searched — zero `saveLayer` blur), contextual `[E]` Interact button/halo, and click-to-inspect popovers.

### Content v4.2.70 (Leaf-Opacity Sharpness, Fog-Free Discovered Nodes, 3D POI Drop Shadows, 10× Level-Up Blood Offering Souls & Clean Map Scenery)
- **Zero Transparency Blur (`WorldMapScreen.tsx`, `LandmarkStructure3D.tsx`):** Moved `opacity` off parent SVG `<g>` wrappers onto individual leaf `<image>`/`<ellipse>`/`<text>` elements so Chromium/WebView never allocates low-res 1× SVG `saveLayer` offscreen bitmaps for transparent cleared events/enemies.
- **100% Crystal-Clear Discovered & Respawned Enemies (`WorldMapScreen.tsx`):** Layered the `world-fog-overlay` below the Y-sorted `visibleNodes + Hero` layer (above terrain + regional landmarks) so every discovered/respawned enemy and POI is completely free of fog-of-war haze after resting.
- **3D Tabletop Depth for Events/POIs & Enemies (`LandmarkStructure3D.tsx`, `WorldMapScreen.tsx`):** Added soft ambient-occlusion ground drop shadows (`url(#heroGroundShadow)`) beneath every POI and enemy cardboard base and boosted POI standee heights (`bonfire: 56`, `shop: 56`, `event: 58`, `treasure: 40`) to match the Hero's 3D tabletop presence.
- **Generous 10× Level-Up Soul Rewards (`game.ts`, `events.ts`, `OverlayScreens.tsx`):** Added `computeEventSoulReward` scaling all Blood Offering (`gain_souls_lose_hp`) events to `10×` the player's current attribute level-up cost (live-calculated in both engine and event UI).
- **Removed Confusing Uninteractable Roadside Props (`landmarks.ts`):** Removed non-interactive roadside `iron_fence` ("小门"), `tree_dead`, `pine_cluster`, `tombstone`, `torch_post`, and `boulder_cairn` standees so every tabletop standee along the road is genuinely interactive, keeping only monumental regional backdrop architecture.

### Content v4.2.69 (Crisp Unfiltered Overworld Map Icons, Transparency for Cleared Nodes & Foot-Fitted Cardboard Bases for All Map Objects)
- **Zero-Blur Overworld Map Icons (`WorldMapScreen.tsx`, `styles.css`):** Removed all CSS/SVG `filter` attributes (`grayscale(1)`, `.map-poi-interact-glow` `drop-shadow`, and Overview glyph `drop-shadow`) from SVG `<g>` icon wrappers inside the zoomed world map — preventing Chromium/WebView from rasterizing SVG icons at 1× user-unit resolution before scaling — and replaced the nearby-POI glow with a crisp radial-gradient floor halo (`#poiInteractHalo`) behind the standee.
- **Transparency-Based "Done" State & Full-Clarity Fog Spotlights (`WorldMapScreen.tsx`):** Kept crisp cardboard standees for defeated enemies/elites/bosses (`showStandee` regardless of `node.active`) and used clean transparency (`opacity: 0.38`) instead of `grayscale(1)` or icon swapping to indicate cleared events, looted chests, and slain enemies; extended `fogNodeClear` spotlights to all discovered map nodes so no icon is hazed by explored twilight mist.
- **Foot-Fitted AI Cardboard Bases for Every Map Object (`LandmarkStructure3D.tsx`, `standeeFootMetrics.ts`, `WorldMapScreen.tsx`):** Measured alpha-channel foot geometry for all 78 standees (all 6 heroes, 56 enemies/bosses, and all 16 `prop_*.webp` POIs/structures/decorations) and replaced all remaining geometry `<ellipse>` bases on `PoiStructure3D` (bonfire, shop tent, shrine, chest) and `ArchitecturalStructure3D` (cathedrals, watchtowers, trees, tombstones, etc.) with foot-fitted `standee_base_minion.webp` corrugated cardboard bases.

### Content v4.2.68 (100% True Physical Layered Cardboard Conversion Complete + Cardboard Tabletop World Map Overhaul)
- **Wave 3 Cards Complete (`215/215`):** Converted the final 2 cards (`card_watcher_divinity.webp`, `card_wither_hex.webp`), completing 100% of all cards, enemies, bosses, relics, and heroes in True Physical Layered Cardboard.
- **All 28 Non-Card Assets Converted (`prop_*.webp`, `bonfire/*.webp`, `attrs/*.webp`, `orb_*.webp`, `osty_companion.webp`):** Replaced all remaining 2D sticker-outline map props, realistic bonfire/attribute icons, combat orbs, and `osty_companion` with crisp physical layered-cardboard standees & emblems (`443` total assets tracked in `cardboard_progress.json`).
- **Cardboard Tabletop World Map & Upright Decorative Standees (`atlas_tile_*.webp`, `landmarks.ts`, `LandmarkStructure3D.tsx`):** Replaced the flat watercolor world atlas with a 5K (`5120×2880`) stacked corrugated-cardboard tabletop continent board (exposed fluted cliffs, concentric dark-slate sea rings, 100% node-on-land alignment) and scattered 25 new upright pop-up cardboard decorative standees (`prop_tree_dead`, `prop_pine_cluster`, `prop_tombstone`, `prop_torch_post`, `prop_boulder_cairn`, `prop_iron_fence`) across all 6 biomes.

### Content v4.2.67 (Wave 3 Cardboard Art — +53 Cards: Silent, Watcher & Shared, 213/215 Done)
- **True Physical Layered Cardboard Card Art (`src/public/art/card_*.webp`):** Converted 53 more cards (`card_si_flechettes` through `card_watcher_wrath`, including all remaining Silent, shared, and nearly all Watcher cards) to the dark layered papercraft shadowbox diorama style (`213/215` cards done, `407` total assets converted, only `card_watcher_divinity` and `card_wither_hex` remaining in Wave 3).

### Content v4.2.66 (Click-Enemy Full Inspection Popover: Enemy Info, Intent & Statuses)
- **Click Enemy Body to Inspect (`CombatScreen.tsx`):** Clicking or tapping an enemy directly (when no card is selected) now opens the unified `InspectPopover` — matching the intent badge click, while preserving card targeting when a card is selected.
- **Unified Enemy Details (`glossary.ts`, `OverlayScreens.tsx`, `styles.css`):** Both clicking the enemy and clicking its intent badge now show the enemy's standee art, tier/HP/Block vital bar, full intent explanation, all active status effects with stacks and descriptions, and any droppable spoil cards.

### Content v4.2.65 (Fog-Free Respawned Enemy Spotlights, 2× Sharper Standee Bases & Tighter Minion Base Proportions)
- **Zero-Haze Respawned Enemy Spotlights (`WorldMapScreen.tsx`):** Added a crystal-clear `fogNodeClear` spotlight cutout inside `worldFogMask` centered directly on every discovered active combat node (`minion`, `elite`, `boss`), eliminating the twilight fog mist veil that previously made respawned enemies outside the Hero's immediate lantern circle look dim and blurry.
- **2× Higher-Resolution Standee Bases (`standee_base_{hero,minion,elite,boss}.webp`):** Re-exported all 4 AI-illustrated cardboard standee bases at `512×256` (up from `256×128`) directly from the `1344×756` originals with exact 2× bbox alignment, eliminating upscaling blur on desktop/HiDPI screens.
- **Tighter Minion Standee Base Proportions (`WorldMapScreen.tsx`):** Tightened `maxBaseW` caps (`minion`: `0.98×`, `elite`: `1.12×`, `boss`: `1.22×`) so wide-stance critters like Red Louse sit on proportional bases instead of oversized saucers relative to the Hero.

### Content v4.2.64 (Crisp Respawned Map Enemies & Battle-Proportional Map Standee Sizing)
- **Crisp Respawned Enemies on World Map (`WorldMapScreen.tsx`):** Removed `filter="grayscale(1)"` from the outer map-node `<g>` (applying it only to cleared friendly POI props) so respawning enemies never toggle an SVG `<g>` filter layer on/off inside the 3D-tilted tabletop plane, and clarified `fogExploredCutout` (`0.86` center clarity) so discovered/respawned enemies outside the immediate lantern stay sharp instead of washed out by twilight fog haze.
- **Battle-Proportional Map Standee Sizing (`WorldMapScreen.tsx`):** Unified hero, minion, elite, and boss map standee sizing using the exact `getHeroSpriteScale` / `getEnemySpriteScale` battle table (`MAP_BATTLE_SCALE = 54 / 156`), so every enemy on the world map has the exact same size proportion relative to the hero as in combat.

### Content v4.2.63 (Wave 3 Cardboard Art — +56 Cards Across Ironclad, Necro, Regent & Silent)
- **True Physical Layered Cardboard Card Art (`src/public/art/card_*.webp`):** Converted 56 more cards (`card_ic_limit_break`, `card_ic_wild_strike`, Necrobinder/Regent/shared cards, and Silent cards through `card_si_finisher`) to the dark layered papercraft diorama style (`160/215` cards done, `354` total assets converted, `55` remaining in Wave 3).

### Content v4.2.62 (Wave 3 Cardboard Art — +36 Ironclad Cards)
- **True Physical Layered Cardboard Card Art (`src/public/art/card_ic_*.webp`):** Converted 36 more Ironclad cards (`inflame` through `whirlwind`) to the dark layered papercraft diorama style (`104/215` cards done, `298` total assets converted, `111` remaining in Wave 3).

### Shell v1.2 / Content v4.2.61 (AI-Illustrated Physical Layered-Cardboard Standee Bases & Cardboard App Icon)
- **Physical Layered-Cardboard Tabletop Standee Bases (`standee_base_{hero,minion,elite,boss}.webp`, `standeeFootMetrics.ts`)**: Replaced all 4 temporary procedural standee bases with true AI-illustrated physical corrugated-cardboard tabletop pedestals matching `bg_outskirts.webp` — distinct Hero (burnished gold riveted ring), Minion (weathered slate-charcoal tiers), Elite (crimson & notched kraft gothic ring), and Boss (gothic paper-cut crown pedestal) designs with real fluted corrugated rims and recessed card slots. Recalibrated `BASE_SLOT_Y_RATIO = 0.362` and `BASE_SOLID_W_RATIO = 0.78` so all 61 heroes, enemies, and bosses plant their feet squarely inside the slot.
- **True Layered-Cardboard App Launcher Icon (`mipmap-*/ic_launcher*.png`, `favicon.png`, `index.html`)**: Replaced the placeholder icon with a handcrafted layered-cardboard shadowbox icon featuring a coiled bonfire sword pierced into a cardboard skull with molten amber paper flames inside a gothic arch, exported across all Android mipmap densities (`#141214` adaptive background) and web favicon.

### Content v4.2.60 (Pixel-Accurate Foot-Fitted Standee Base Placement Across All 61 Heroes, Enemies & Bosses)
- **Full 61-Sprite Foot-Anchor Audit & Placement Engine (`standeeFootMetrics.ts`, `WorldMapScreen.tsx`)**: Measured the exact alpha-channel bottom padding, foot contact horizontal center, and foot span of all 6 Heroes, 36 Enemies, and 19 Bosses. Every standee on the world map now dynamically sizes its base to comfortably wrap its foot span (`1.38×` clearance) and plants its actual feet dead-center into the standee slot (`slotSink = 2.8`) — eliminating all floating, rim overhang, and horizontal drift (e.g., Jaw Worm `+17.2%`, Gremlin Nob/Ash Brute `+12.8%`, Red Louse `+10.8%`, and Hero left/right pivot drift).

### Content v4.2.59 (Fix Blurry Hero & Enemy Map Standees on Desktop Web)
- **Eliminate 1× SVG Filter Rasterization Blur on Map Standees** (`styles.css`): Removed CSS `filter: drop-shadow(...)` from `.map-standee-25d`, `.map-hero-pawn`, and `.map-hero-walking` SVG `<g>` elements. On desktop Chromium/Skia, SVG `<g>` CSS filters forced `512×512` cardboard standees to rasterize into tiny 1× SVG user-space buffers (`44×48`–`72×76` px) before ~2.9× viewBox+perspective upscaling; removing the filter restores full crispness to all hero and enemy cardboard standees on the world map.

### Content v4.2.58 (3D Tabletop Standee Bases for Hero & All Enemies + Crisp Map Standee Rendering)
- **3D Shaded Tabletop Standee Bases (`standee_base_{hero,minion,elite,boss}.webp`)** (`WorldMapScreen.tsx`): Replaced the flat SVG-ellipse hero base with high-detail 2×-supersampled 3D cylindrical wooden/metallic tabletop standee pedestals featuring directional lighting, corrugated/lathe grain, beveled rims, chamfered cardboard-plug slots, and ambient-occlusion ground shadows.
- **Unified Enemy Cardboard 立绘 + Base on Map** (`WorldMapScreen.tsx`, `styles.css`): Every active discovered Minion, Elite, and Boss now renders its full cardboard standee plugged into its matching 3D tabletop base (removed the `distToHero < 520` cutoff so respawning enemies always show their standee after resting), and removed `will-change: transform` from `.map-tabletop-plane` to eliminate 1× texture-cache blur on SVG standees.

### Content v4.2.57 (Sweeping Paper-Cut Slash VFX Redesign)
- **Sweeping Razor-Curved Paper-Cut Slash VFX** (`CombatVfxOverlay.tsx`, `styles.css`): Replaced blocky static polygon slashes with a 3-layer directional papercraft cut — (1) a high-velocity curved Bezier crescent blade that sweeps across the target via `clip-path` wipe (`0.26s`), (2) a momentary dark X-Acto paper-cut slit with a fine torn cream paper-pulp lip that lingers briefly after the blade passes, and (3) delicate kraft/cream paper shavings flying outward along individual trajectories with gravity.

### Content v4.2.56 (Cut-Cardboard Combat Slash VFX & Persistent Greyed-Out Map Node Records)
- **Physical Cut-Cardboard Slash & Combat VFX** (`CombatVfxOverlay.tsx`, `styles.css`): Replaced smooth neon-glowing SVG stroke slashes with multi-layered torn kraft/parchment cardstock blade-rip cutouts, dark ink outlines, offset paper drop-shadows (zero blur radius for faster Adreno 610 rendering), flying cut-paper scraps, and snappy stop-motion pop-up animation across all attack/shield/enemy-hit VFX.
- **Persistent Map Records for All Cleared Nodes** (`WorldMapScreen.tsx`): Removed the filter that deleted defeated Elites and Bosses from the world map. All discovered/cleared encounters and POIs (minions, elites, bosses, events, treasures, shops, bonfires) now remain permanently on the map, staying greyed out (`opacity: 0.48`, `grayscale(1)`) with their distinct icons when inactive/unrefreshed.

### Content v4.2.55 (Viewport-Scoped Fog Fix, Zero-Flicker Mask, Two-Tap Reward/Shop Cards & Fight vs Chest Icon Sizing)
- **Viewport-Scoped Fog Mask (`WorldMapScreen.tsx`):** Fixed messed-up fog on map resume and occasional Android WebView flickers by setting explicit `maskUnits="userSpaceOnUse"` on `#worldFogMask` and scoping both the mask and mist rects to the active camera viewport (`~50×` less GPU mask memory, eliminating Adreno 610 tile-cache eviction).
- **Two-Tap Touch Card Rewards & Shop (`SpoilsStage.tsx`, `OverlayScreens.tsx`):** Post-battle/treasure card rewards and Hollow Peddler shop cards now require two taps on touch devices (1st tap highlights/raises with `Tap again to take` / `Tap again to buy`, 2nd tap confirms; desktop mouse stays 1-click).
- **Fight Icons ~30% Larger Than Chests (`WorldMapScreen.tsx`, `LandmarkStructure3D.tsx`):** Resized treasure chest (`28×26`) and scaled both active fight standees (`58×62` minion, `66×70` elite, `82×88` boss) and defeated/overview fight icons (`36px` gaming / `22px` overview) so fights always read ~30% larger than chests.

### Content v4.2.54 (Moto G Performance Boost, Normalized Map Icons, Two-Tap Touch Cards & Hero Standee Base)
- **Moto G Performance Fix (`WorldMapScreen.tsx`, `EmberCanvas.tsx`, `styles.css`):** Removed 3 full-world SVG `<feTurbulence>` + `<feDisplacementMap>` fog filters that forced CPU rasterization every frame on mobile WebView, replacing them with GPU-composited `<pattern>` mist layers (`#worldFogBanks`, `#worldFogWisps`); capped `EmberCanvas` to 16 particles @ ~30fps on compact viewports and disabled `backdrop-filter: blur()` on mobile (`<= 460px` height).
- **Normalized Map Node Sizes (`WorldMapScreen.tsx`, `LandmarkStructure3D.tsx`):** Resized treasure chests (`34×32`) below fight standees (`54×58` minion, `62×66` elite, `78×84` boss) and aligned overview icon hierarchy (`boss > elite > bonfire > minion > shop > event > treasure`).
- **Two-Tap Touch Card Selection (`CombatScreen.tsx`):** All playable cards on touch now use two-tap confirmation (1st tap highlights/raises card, 2nd tap plays it — including single-enemy attacks, removing the drag-only restriction while keeping drag & tap-enemy targeting).
- **Hero Tabletop Standee Base & Walk Hop (`WorldMapScreen.tsx`, `styles.css`):** Added a physical dark-wood & brass-rimmed tabletop standee base (`底座`) with card slot under the world-map hero and upgraded `.map-hero-walking` into a crisp board-game-piece hop-slide animation with synchronized ground-shadow pulse.

### Content v4.2.53 (Wave 3 Cardboard Art — +42 Ironclad Cards)
- **True Physical Layered Cardboard Card Art (`src/public/art/card_ic_*.webp`):** Converted 42 more Ironclad cards (`blood_for_blood` through `iron_wave`) to the dark layered papercraft diorama style (`68/215` cards done, `262` total assets converted).

### Content v4.2.52 (Landscape Phone Spoils / Reward Screen Layout Fix)
- **Side-by-Side Landscape Phone Rewards (`SpoilsStage.tsx`, `styles.css`):** Fixed vertical overlap on 20:9 phone screens (`@media (max-height: 460px)`) where Souls overlapped the `Treasure Found` heading and the `Skip` button covered the reward cards; when both non-card spoils (Souls/Relics) and Card choices appear, `.spoils-loot-stage` now uses a balanced 2-column landscape grid with crisp un-zoomed cards and compact header/actions.

### Content v4.2.51 (Hero Select Dossier Stability — Locked Embark Y-Position Across All 6 Classes)
- **Zero-Jitter Hero Dossier (`styles.css`):** Locked `.title-v2-dossier-name` and `.title-v2-dossier-stats` to single lines (`white-space: nowrap`, `flex-wrap: nowrap`), added consistent vertical slot `min-height`s for epithet/description/dossier, scaled HP & relic text properly on 20:9 phones (`11.5px`), and pinned `.title-v2-embark-row` with `margin-top: auto` so the **Embark** button stays at the exact same Y coordinate across all 6 heroes.

### Content v4.2.46 (Aggressive Anti-Officeware Overhaul: Painted Title Logo & Unboxed Standee Class Select — OTA Only)
- **Painted `SOULSLAY` Logo & Unboxed Floating Menu (`public/art/title_logo.webp`, `TitleScreen.tsx`, `styles.css`):** Replaced the HTML `<h1>` title text with a bespoke hand-inked carved iron/gold `SOULSLAY` wordmark; removed boxed menu button chrome in favor of unboxed floating glowing serif menu calls with dual ember-sword pointers and brush-smoke hover underlines; pruned dead `.title-crest-svg` and conflicting mobile rules.
- **Zero-Box Theatrical Class Select (`ClassSelectScreen.tsx`, `styles.css`):** Stripped all pill/tile/box wrappers from HP, Souls, Relic, Back arrow, and vessel switcher—now uses floating stats + naked clickable relic crest beside the sculpted hero name, a dynamic class-colored firelight aura under the hero standee, **6 unwrapped full-body miniature cardboard standees** along the bottom edge (dimmed silhouettes vs. glowing active hero), a naked floating `←` arrow, and a glowing carved `EMBARK →` call.

### Content v4.2.45 (Visual-First Class Select Overhaul — Fewer Words, Companions & Portrait Medallions — OTA Only)
- **Visual-First Class Select (`ClassSelectScreen.tsx`, `App.tsx`, `styles.css`):** Removed the `CHOOSE YOUR VESSEL` header and multi-sentence class/relic prose paragraph; added clickable **Osty** (Necrobinder) and **Lightning Orb** (Defect) companions right on the hero diorama; turned HP, Souls, and starting Relic into chamfered icon chips (relic opens `InspectPopover` on click); switched the bottom vessel bar to portrait-only octagonal hand-cut medallions; replaced `.btn.btn-primary` `"Embark as ..."` with a forged chamfered `EMBARK →` banner and `←` corner seal.

### Content v4.2.44 (Title Screen Anti-Officeware Overhaul — Bespoke Crest & Forged Medieval Banners — OTA Only)
- **Hand-Painted Bonfire-Sword Crest (`public/art/title_crest.webp`, `TitleScreen.tsx`, `styles.css`):** Replaced the 4-path flat vector `<svg>` crest and keynote horizontal divider with a bespoke hand-inked dark-fantasy bonfire-sword emblem matching the tabletop standee art style.
- **Forged Medieval Menu Banners & Grounded Framing (`TitleScreen.tsx`, `styles.css`):** Replaced flat top/bottom-bordered web-nav menu bars with hand-cut chamfered crimson-ember & dark-iron banners (`Continue` / `New Run`), added floor contact shadows and responsive standee sizing, and tightened corner copy (`✦ Update vX.Y.Z`, `v4.2.44`).

### Content v4.2.43 (Fewer Words, More Visuals UI Sweep, Seamless Fog of War & Victory/Spoils Tabletop Overhaul — OTA Only)
- **Crisp Visual-First Copy (`OverlayScreens.tsx`, `BonfireScreen.tsx`, `CombatScreen.tsx`, `WorldMapScreen.tsx`, `AGENTS.md`):** Renamed `POSSIBLE SPOILS` → `DROP`; tightened verbose buttons, ribbons, and map prompts (`Pick 1`, `Discard`, `Keep`, `Skip`, `Leave loot?`, `Purify · ✦75`, `Reinforce`, `[E] Trade`, `Click · Fast Travel`, `Approach to fight`); added `.combat-choice-stage.centered` so Shop Purify and Bonfire Forge stay centered while Combat Discard stays anchored low; documented the **Fewer words, more images** UI rule in `soulslay/AGENTS.md`.
- **Seamless Fog of War (`WorldMapScreen.tsx`):** Eliminated moving black rectangular tile seams caused by fog pattern ellipses overflowing their `640×640` / `480×480` `<pattern>` bounds—moved the dark unexplored base veil to a static full-world `<rect>` and confined all drifting mist puffs strictly inside their tile bounds.
- **Victory / Spoils Tabletop Overhaul (`OverlayScreens.tsx`, `styles.css`):** Replaced plain `SPOILS OF BATTLE` heading, unframed relic button, flat card row, and rectangular `.btn` buttons with a hand-cut dark-gilded banner (`VICTORY` / `BOSS SLAIN`), chamfered loot medallions, a deckled parchment relic plaque, an organic fanned 3-card spread, and forged chamfered action buttons.

### Content v4.2.42 (In-World Discard/Choice Tabletop Ritual & Tight Dual-Layer Fog of War — OTA Only)
- **In-World Discard / Choice Tabletop Ritual (`CombatScreen.tsx`, `styles.css`):** Replaced the full-screen blurred blackout modal with a bottom-weighted vignette keeping enemy intents, HP, and hero readable above; replaced the geometric hexagon + redundant prose with a compact hand-torn parchment banner + diegetic diamond selection pips; replaced the generic `✓` checkbox with custom hand-inked SVG action seals + smoky ash-dim discard rim; added organic card-fan tilt (≤7 cards) with generous zero-clip padding; wired live card metrics to `activeTargetEnemy`; added double-click (1-card choices) and `1–9` / `Enter` / `Space` keyboard support.
- **Tight "Find by Surprise" Dual-Layer Fog of War (`game.ts`, `WorldMapScreen.tsx`):** Tightened `FOG_LANTERN_RADIUS` (`230 → 108`) and `FOG_CIRCLE_MIN_SPACING` (`64 → 40`) to match surprise-trigger exploration, and upgraded `<mask id="worldFogMask">` to a dual-layer shadow (full candlelit clarity in the tight live lantern around the player, soft `0.64` twilight veil over previously explored paths, and deeper `0.94` rolling mist over unexplored lands).

### Content v4.2.41 (Multi-Card Enemy Intent & Spoils Inspector, Defect-Only Orbs, Closer Combat Framing & Discard/Choice Tabletop Ritual — OTA Only)
- **Multi-Card Enemy Intent & Spoils Inspector (`glossary.ts`, `CombatScreen.tsx`, `OverlayScreens.tsx`, `styles.css`):** Replaced pipe-delimited `| Drops: ...` spreadsheet text on enemy intent inspection with a multi-card tabletop spread: a hand-cut parchment **Intent Card** (with enemy portrait medallion) paired beside a **Possible Spoils** tray displaying the actual illustrated `CardView` game cards droppable for your class.
- **Defect-Only Orb Slots & UI (`combat.ts`, `CombatScreen.tsx`, `engine.test.ts`):** Restricted starting Arcane Orb slots (`3`) and the orbiting Orb astrolabe UI strictly to the **Defect** class; Ironclad, Silent, Watcher, Necrobinder, and Regent now start with `0` orb slots and never display empty orb sockets.
- **Closer Hero–Enemy Combat Framing (`artMap.ts`, `CombatScreen.tsx`):** Pulled hero (`heroXPercent: 23 → 31`) and enemies (`enemyRightPercent: 14 → 22`, dynamically adjusting `-4%` per extra enemy in multi-enemy groups so the front enemy stays close without overlap) inward for tighter, more dramatic face-to-face combat framing.
- **Discard / Choice Tabletop Ritual Overhaul (`CombatScreen.tsx`, `styles.css`):** Replaced the unstyled default HTML button (`Confirm (0 / 1)`) and flat banner on the combat card-choice overlay (Discard / Exhaust / Upgrade / Scry / Fetch) with a hand-cut double-trimmed parchment banner, a forged crimson-and-gold chamfered wax-seal action button, and contextual action verbs (`Choose 1 Card`, `Discard Card`, `Exhaust Card`, `Forge Card`, `Keep All`).

### Content v4.2.40 (Character Art Style Unification & Formidable Enemy Rescaling — OTA Only)
- **Realistic ~6.5–7-Head Dark-Fantasy Hero Standees (`public/art/hero_*.webp`, `img_repo/`):** Redrew all 6 playable hero sprites (`ironclad`, `silent`, `defect`, `watcher`, `necrobinder`, `regent`) from chibi (~2.5–3-head) proportions into unified realistic adult dark-fantasy ~6.5–7-head hand-inked tabletop cardboard standees with matching warm cream die-cut borders, facing 3/4 right. Archived the 6 former chibi sprites in `img_repo/` and logged them in `img_repo/INDEX.md`.
- **Unified Humanoid Heights & Formidable Enemy Scaling (`artMap.ts`, `engine.test.ts`):** Recalibrated `HERO_SPRITE_SCALES` (unified ~156px human body height across all 6 classes, accounting for Necrobinder's scythe arc and Regent's raised sword tip) and `ENEMY_SPRITE_SCALES` so humanoid minions (`cultist`, `blue_slaver`, `devoted_sculptor`, `frog_knight`, `axebot`) match hero height (`150–162px`), Tier 1 beasts/critters (`red_louse`, `shrinker_beetle`, `byrd`, `spiny_toad`, `acid_slime`, `jaw_worm`) are scaled up to formidable `124–144px`, elites tower at `172–196px`, and bosses command `184–234px` (with humanoid bosses like `boss_the_kin` & `boss_queen` tuned to ~1.18–1.20× Dark Souls boss proportions).

### Content v4.2.39 (Round 6 Task #9 Fix: Pass `previewCopies` Instead of Level to `formatRelicDescription` — OTA Only)
- **Accurate Lv.3–Lv.5 Relic Preview (`OverlayScreens.tsx`):** Fixed `RewardScreen` and `ShopScreen` to pass `previewCopies` (rather than `previewLvl`) into `formatRelicDescription(def, previewCopies)` so Lv.3/Lv.4/Lv.5 merge previews and post-claim/post-sold descriptions resolve exact threshold values.

### Content v4.2.38 (Round 6 Task #9: Preview Merged Relic Level & Effect on Duplicate Drops in Reward & Shop — All 9 Round 6 Items Complete! — OTA Only)
- **Before → After Relic Merge Previews (`OverlayScreens.tsx`):** Updated `RewardScreen` and `ShopScreen` to show `(Lv.X → Lv.Y)` / `(Lv.X → Merge)` indicators and `formatRelicDescription(def, previewLvl)` for owned duplicate relics so players see the exact merged effect before claiming or purchasing. Completes all 9/9 Round 6 Hostile Game Director items.

### Content v4.2.37 (Round 6 Task #8: Prevent Stacked `Escape` Handlers from Closing Two Overlays at Once — OTA Only)
- **Single-Layer `Escape` Dismissal (`App.tsx`, `BonfireScreen.tsx`, `OverlayScreens.tsx`):** Registered `App.tsx`'s top-level modal `Escape` listener in the capture phase with `e.stopImmediatePropagation()` and passed `modalOpen` to `BonfireScreen` and `ShopScreen` so pressing `Escape` closes strictly the topmost overlay.

### Content v4.2.36 (Round 6 Task #7: Pass `liveMetrics` to Floating Dragged Cards & Choice Overlay Cards — OTA Only)
- **Live Cost & Coloring Everywhere (`CombatScreen.tsx`):** Replaced `descriptionOverride={formatLiveCardDescription(...)}` with `liveMetrics={computeLiveCardMetrics(...)}` on both `floating-drag-card` and `combat-choice-overlay` `CardView` instances so dragged and choice-modal cards preserve dynamic energy costs and green/red boost/nerf highlighting.

### Content v4.2.35 (Round 6 Task #6: Suppress `LETHAL` Badge on Unplayable Cards — OTA Only)
- **Playable-Only `LETHAL` Indicators (`CombatScreen.tsx`):** Gated `showLethal` on `!enemyTurnBusy && !combat.forceEndTurn && isCardPlayableInCombat(combat, focusedCardInst, registry)` so 0-energy or restricted unplayable cards never flash false `LETHAL` badges on enemies.

### Content v4.2.34 (Round 6 Task #5: Delete Zero-Stack `strength`/`dexterity`/`focus_orb` Status Entries — OTA Only)
- **Clean Status Maps (`combat.ts`, `engine.test.ts`):** Updated `addStatus` to delete any status key when `next === 0` (while preserving negative `< 0` stacks for `strength`, `dexterity`, and `focus_orb`) so bogus `0` badges never linger after temporary buffs/debuffs expire; added 57th Vitest test.

### Content v4.2.33 (Round 6 Task #4: Accurate `LETHAL` Preview for `ignoreBlock: true` Unblockable Cards — OTA Only)
- **Unblockable `LETHAL` Preview (`combat.ts`, `engine.test.ts`):** Routed `step.ignoreBlock` damage steps in `computeLiveCardMetrics` into `totalUnblockableDmg` so `nb_spectral_lance` and `rg_radiant_lance` accurately display `LETHAL` when piercing enemy Block; added 56th Vitest test.

### Content v4.2.32 (Round 6 Task #3: Emit VFX & Combat Log on Enemy Debuffs, Enemy Self-Buffs, and Player Regen — OTA Only)
- **Zero Silent Combat Mutations (`combat.ts`, `engine.test.ts`):** Emitted `status_applied` floating VFX and combat log entries when enemies inflict debuffs or gain self-buffs in `resolveSingleEnemyTurn`, emitted `heal` floating VFX and log when `Regen` heals the player in `beginPlayerTurn`, and added 55th Vitest test.

### Content v4.2.31 (Round 6 Task #2: Telegraph Enemy `selfStatus` Buffs on Combined Intent Badges — OTA Only)
- **Complete Enemy Intent Telegraphs (`CombatScreen.tsx`):** Rendered `intent.selfStatus` (`StatusSigilIcon` + `+amount`) alongside `damage`, `block`, and debuff icons on enemy intent badges so all 22 combined intents (Guardian/Doormaker `Thorns`, Jaw Worm/Cultist/Time Eater/Giant Head `Strength`, etc.) telegraph self-buffs clearly at a glance.

### Content v4.2.30 (Round 6 Task #1 [S0]: Prevent Mid-Enemy-Turn Autosave Corruption & `forceEndTurn` Reload Stranding — OTA Only)
- **Safe Combat Autosave (`game.ts`, `App.tsx`, `engine.test.ts`):** Added `isSafeToPersistState(state, enemyTurnBusy)` and gated `persistRunNow` + autosave `useEffect` so half-resolved mid-enemy-turn (Phase D/E) and pending `forceEndTurn` combat snapshots are never written to `localStorage` (persisting immediately once Phase F finishes or combat ends), added an automatic recovery effect for any legacy `forceEndTurn: true` save, and added 54th Vitest test.

### Content v4.2.29 (Round 5 Task #7: Add `Escape` Key Dismissal to Bonfire Forge Confirm & Shop Purify Overlays — All 7 Round 5 Items Complete! — OTA Only)
- **Modal `Escape` Accessibility (`BonfireScreen.tsx`, `OverlayScreens.tsx`):** Added `Escape` keydown listeners to dismiss `forgeConfirm` in `BonfireScreen` and step back `purifyConfirm` → `purifyOpen` in `ShopScreen`. Completes all 7/7 Round 5 Hostile Game Director items.

### Content v4.2.28 (Round 5 Task #6: Fix Negative Status Floating VFX Formatting — OTA Only)
- **Clean Status VFX Formatting (`CombatScreen.tsx`):** Prepended `+` only when `val > 0` in `status_applied` floating VFX so temporary Strength/Dexterity debuffs (`Piercing Wail`, `Dark Shackles`) display `-6 Strength` instead of `+-6 Strength`.

### Content v4.2.27 (Round 5 Task #5: Short-Circuit Post-Play Relics When `Beat of Death` Kills Player — OTA Only)
- **Lethal `Beat of Death` Short-Circuit (`combat.ts`, `engine.test.ts`):** Immediately invoked `checkCombatEnd` and broke out of boss reaction hooks if `beat_of_death` drops `state.hp <= 0`, ensuring post-play relics (`Ward Talisman`, `Blood Chalice`, `Ornamental Fan`, etc.) never trigger for an already-dead player; added 53rd Vitest test.

### Content v4.2.26 (Round 5 Task #4: Prevent `WorldMapScreen` Global `Enter`/`Space` from Hijacking Focused Buttons — OTA Only)
- **Keyboard Focus Safety (`WorldMapScreen.tsx`):** Guarded the `Enter`/`Space` interact shortcut so pressing `Enter` or `Space` while a button or link has keyboard focus activates that control instead of hijacking it to interact with a nearby Bonfire/Shop.

### Content v4.2.25 (Round 5 Task #3 Fix: Zero Hand-Tray Protrusion at 540p/620p — OTA Only)
- **540p Hand-Tray Clearance (`styles.css`):** Tightened `.hand-row` in `@media (max-height: 640px)` (`min-height: 174px; padding: 20px 10px 10px; margin-top: -8px;`) and scaled `.game-card.illustrated-card` (`118×168px`) + `.hand-row.compact-hand .game-card.illustrated-card` (`114×162px`) in `@media (max-height: 620px)` so hand cards sit at `0px` protrusion above `.combat-bottom` on both 540p and 480p viewports.

### Content v4.2.24 (Round 5 Task #3: Fix Battle Arena Vertical Clipping & 480p Hand-Tray Overlap on Tall Bosses — OTA Only)
- **Responsive Stage Headroom (`styles.css`, `CombatScreen.tsx`):** Added an intermediate `@media (max-height: 640px)` tier (`--stage-scale: 0.82`, `--ground-plate-offset: 36px`, `.combat-bottom` `174px`), tightened `@media (max-height: 500px), (max-width: 960px)` to `--stage-scale: 0.65` / `--ground-plate-offset: 24px` (with `.hand-row` `margin-top: -8px`), and wired Hero & Enemy stages in `CombatScreen.tsx` to `var(--ground-plate-offset, 46px)` so tall bosses and status bars never clip the Top HUD or overlap the hand tray on 540p/480p viewports.

### Content v4.2.23 (Round 5 Task #2: Cap Corrupt Heart `LETHAL` at 200 HP/Turn & Live Previews for `Judgment`/`Pressure Points`/`Dodge and Roll` — OTA Only)
- **Accurate Boss `LETHAL` & Live Previews (`combat.ts`, `engine.test.ts`):** Clamped projected HP loss in `computeLiveCardMetrics` by `Math.max(0, 200 - combat.heartDamageThisTurn)` for `boss_corrupt_heart` so `LETHAL` never false-triggers past the Invincible cap, and added live preview & `LETHAL` support for `judgment_execute` (`Judgment`), `damage_per_mark` (`Pressure Points`), and `next_turn_block` (`Dodge and Roll`); added 52nd Vitest test.

### Content v4.2.22 (Round 5 Task #1: Persist Shop Stock & Purify State Per Node — OTA Only)
- **Per-Node Shop Persistence (`types.ts`, `game.ts`, `engine.test.ts`):** Added `shopsByNodeId` on `GameState` (synced across `openShop`, `buyShopItem`, `purifyCardAtShop`, `deserializeSave`, and reset on `startNextNgPlus`) so bouncing between shops can no longer infinitely reroll stock or bypass the per-shop Purify limit; added 51st Vitest test.

### Content v4.2.21 (Round 4 Task #12: Sync `docs/gen_ui.md` with `v4.2.x` — All 12 Round 4 + 2 User Directive Items Complete! — OTA Only)
- **Design Doc Sync (`docs/gen_ui.md`):** Updated `BIOME_STAGE_SPECS` → `BIOME_STAGE_VARIANTS` (12 arenas, 2 per biome), documented universal sprite scaling (`HERO_SPRITE_SCALES` / `ENEMY_SPRITE_SCALES` / `--stage-scale`), Osty companion standee, class-specific card pools, True Zero-Preview Discovery-by-Triggering (boss fog sole exception), `M`-only overview toggle, and replaced obsolete `.art-backdrop`/`.energy-orb` references in the z-index table. Completes all 12/12 Round 4 Hostile Game Director items + User Directives U1 & U2.

### Content v4.2.20 (Round 4 Task #11: Prune Dead Legacy CSS Rules — OTA Only)
- **CSS Hygiene (`styles.css`):** Pruned unused legacy selectors (`.map-loot-preview`, `.bonfire-medallion-orb`, `.card-art-frame`, `.card-desc`, `.soul-altar-*`, and `.combat-stage-backdrop`) verified to have zero JSX usages while preserving active `.card-desc-text`.

### Content v4.2.19 (Round 4 Task #10: Stop `WorldMapScreen` from Hijacking `Tab` Globally — OTA Only)
- **Keyboard Accessibility (`WorldMapScreen.tsx`):** Removed `Tab` from the global map-overview toggle shortcut (keeping `M` only) so standard keyboard `Tab` focus navigation works cleanly across all controls.

### Content v4.2.18 (Round 4 Task #9: Pass `locationId` to `getBiomeBg` in `OverlayScreens` — OTA Only)
- **Seamless Arena Continuity (`OverlayScreens.tsx`):** Updated `getBiomeBackdrop` to pass `state.reward?.sourceNodeId ?? state.currentNodeId` as the second argument to `getBiomeBg` so Reward and Death screens keep the exact location-specific battle arena variant instead of snapping back to variant #1.

### Content v4.2.17 (Round 4 Task #8: Eliminate `WorldMapScreen` 60 FPS Walk Memoization Churn & Per-Frame Node Scans — OTA Only)
- **Zero-Allocation 60 FPS Map Walking (`WorldMapScreen.tsx`, `game.ts`):** Narrowed `visibleNodes` dependencies from `[allNodes, isDev, state]` to `[allNodes, isDev]` (preventing `visibleNodes` and `sortedStaticDepthItems` from rebuilding on every walk commit), reused `allNodesRef` in the 60 FPS RAF trigger loop, and added a `WeakMap`-backed `getNodeList` cache + squared-distance scan in `getBlockingRegionGate`, `getNearbyInteractableNode`, and `updatePlayerPositionAction` to eliminate per-frame `Object.values(state.map.nodes)` allocations.

### Content v4.2.16 (Round 4 Task #7: Fix `ClassSelectScreen` Miniature Signature Card Specificity — OTA Only)
- **Miniature Fan Card CSS (`styles.css`):** Added `.class-fan-slot .game-card.illustrated-card` rules (plus scaled `.illus-cost-gem`, `.illus-cost-num`, `.illus-title`, `.illus-type-label`, `.illus-desc`, `.illus-star-cost`, and mobile/480p sizing) after all `.illustrated-card` media rules so Class Select signature cards render at crisp miniature fan proportions instead of full combat card size.

### Content v4.2.15 (User Directive U2 + R4 Task #6 Fix: Cascade-Safe `--stage-scale` on Osty & `.sprite-stage-wrap` — OTA Only)
- **Cascade-Safe Responsive Stage Scaling (`styles.css`):** Wired `.osty-companion-stage`, `.osty-companion-sprite`, `.osty-ground-shadow`, and `.sprite-stage-wrap` directly to `calc(... * var(--stage-scale, 1))` in their canonical base rules and removed overridden earlier media-query declarations so Osty and stage wrappers scale cleanly under both `max-height: 500px` and `max-width: 960px`.

### Content v4.2.14 (User Directive U2 + R4 Task #6: Universal Character & Enemy Size Rescaling + Mobile Osty Scaling — OTA Only)
- **Universal Sprite Rescaling (`artMap.ts`, `CombatScreen.tsx`, `styles.css`, `engine.test.ts`):** Added opaque-fill-normalized `HERO_SPRITE_SCALES` (all 6 classes) and `ENEMY_SPRITE_SCALES` (all 48 enemies/bosses) with 4 lore-accurate height tiers (small critters `92–112px` < heroes/humanoids `134–154px` < elites `162–188px` < towering bosses `184–232px`, plus wide `maxWidth: 280px` for `Donu & Deca` and `Kaiser Crab` so they never squish shorter than heroes), proportional `--shadow-w` footprints, unified `--stage-scale: 0.68` mobile/480p scaling, responsive mobile scaling for Osty (`.osty-companion-stage`, `.osty-companion-sprite`, `.osty-ground-shadow`), and 50th Vitest test.

### Content v4.2.13 (User Directive U1: True Zero-Preview Discovery-by-Triggering — OTA Only)
- **Zero-Preview Discovery (`game.ts`, `WorldMapScreen.tsx`, `engine.test.ts`):** Removed blanket proximity pre-discovery (`POI_DISCOVER_RADIUS`) and hid `getNearbyInteractableNode` prompts for undiscovered POIs in NORMAL mode so enemies, events, chests, shops, and unlit bonfires reveal **nothing** until triggered. Walking into trigger range (`POI_TRIGGER_RADIUS = 52`) of an active event, treasure chest, or first-time shop now auto-triggers it immediately (just like enemies), while active boss arenas remain the sole exception with their swirling atmospheric boss fog curtain.

### Content v4.2.12 (Round 4 Task #5 Fix: Clean Hover Shadow on `.map-interact-fab` & Explicit Border Reset on `.atlas-whisper-nav` — OTA Only)
- **Clip-Path Hover Polish (`styles.css`):** Replaced outer `box-shadow` on `.map-interact-fab:hover` with `inset` ring + `filter: drop-shadow(...)` so hover never strips the inset border or gets clipped by `clip-path`, added explicit `border: none; border-radius: 0;` to `.atlas-whisper-nav` controls, and added `.boss-mechanic-badge.time-warp.urgent:hover` brightness feedback.

### Content v4.2.11 (Round 4 Task #5: Convert Remaining Rectangular/`999px` Pills & Fix `clip-path` Clipped Shadows — OTA Only)
- **Hand-Cut UI & Shadow Polish (`styles.css`):** Converted `.keyword-callout-chip`, `.boss-mechanic-badge`, `.rune-plaque-cost-seal`, `.illus-star-cost`, and `.atlas-whisper-nav` controls from plain rectangles / `999px` pills into notched/deckled `clip-path` silhouettes, and replaced clipped outer `border`/`box-shadow` with `inset` rings + `filter: drop-shadow(...)` on `.end-turn-btn`, `.map-interact-fab`, `.lore-vellum-slip`, and `.rune-plaque-card.can-channel:hover`.

### Content v4.2.10 (Round 4 Task #4: Live Previews & `LETHAL` Support for 5 Missing EffectStep Kinds — OTA Only)
- **Complete Live Card Previews (`combat.ts`, `engine.test.ts`):** Added live damage/block preview and `LETHAL` calculations in `computeLiveCardMetrics` for `damage_per_status` (`Time's Up`), `random_enemy_damage` (`Sword Boomerang`, `Rip and Tear`, `Ragnarok`, `Osty Rampage`, `Starfall`), `exhaust_hand_damage` (`Fiend Fire`, `Funeral Pyre`), `second_wind` (`Second Wind`), and `if_stance` (`Halt`); added 49th Vitest test.

### Content v4.2.9 (Round 4 Task #3: Filter Enemy `Drops:` UI by Class Pool & Remove Starter Dead Drops — OTA Only)
- **Class-Accurate Enemy Drops (`CombatScreen.tsx`, `WorldMapScreen.tsx`, `enemies.ts`, `engine.test.ts`):** Filtered enemy inspect `Drops:` lists in both Combat and World Map through `isCardInClassPool(state.classId, def)`, replaced the 3 starter-rarity dead drops (`df_zap`, `rg_venerate`, `rg_falling_star`) in `enemies.ts` with valid non-starter class cards (`df_ball_lightning`, `rg_gathering_light`, `rg_starlight_slash`), and added a Vitest guard preventing starter/special/curse/status cards in enemy drop tables.

### Content v4.2.8 (Round 4 Task #2: Route `Choke` Through `applyDamageToEnemy` for Corrupt Heart Cap — OTA Only)
- **Corrupt Heart Invincible Cap Fidelity (`combat.ts`, `engine.test.ts`):** Routed `Choke` HP loss in `applyCardPlayPreHooks` through `applyDamageToEnemy(..., ignoreBlock = true, ..., isAttack = false)` so it ignores enemy Block without triggering enemy Thorns while strictly enforcing Corrupt Heart's 200 HP/turn `Invincible` cap; added 48th Vitest test.

### Content v4.2.7 (Round 4 Task #1: Fix Corrupt Heart `Beat of Death` Non-Attack Routing — OTA Only)
- **Authentic `Beat of Death` (`combat.ts`, `engine.test.ts`):** Added `{ isBeatOfDeath: true }` non-attack routing in `applyDamageToPlayer` so Corrupt Heart's `Beat of Death` ignores Wrath/Vulnerable scaling, does not strip Plated Armor, and never triggers Bronze Scales/player Thorns/Flame Barrier retaliation (while still being absorbed by Block, Osty, Intangible, and Buffer); added 47th Vitest test.

### Content v4.2.6 (User Playtest #5: Multi-Location Battle Backgrounds per Area — OTA Only)
- **12 Bespoke Battle Arenas (`artMap.ts`, `CombatScreen.tsx`, `public/art/bg_*.webp`, `engine.test.ts`):** Generated 6 additional hand-painted Dark Paper Cardboard battle arena backdrops (`bg_outskirts_bridge`, `bg_undercroft_cavern`, `bg_sunken_cloister`, `bg_hive_ossuary`, `bg_beyond_observatory`, `bg_glory_kiln`) — giving every biome 2 distinct arenas (12 total), each with its exact measured `groundYPercent` (`81–87%`), deterministically assigned per map location (`nodeId`); added 46th Vitest test.

### Content v4.2.5 (User Playtest #4: Raise Card Title, Type Plaque & Description Ink Alignment — OTA Only)
- **Card Text Centering (`styles.css`):** Raised `.illus-title` (`top: 5.4%`, `height: 6.8%`), `.illus-type-label` (`top: 57.8%`, `height: 5.6%`), and `.illus-desc` (`top: 65.5%`, `bottom: 13.0%`) so card titles, type labels, and description ink sit squarely centered inside the painted top ribbons, metallic plaques, and parchment scrolls across all 4 card frames.

### Content v4.2.4 (User Playtest #3 Fix: Zero-Halo Clean Chroma-Key on Osty Standee — OTA Only)
- **Clean Osty Alpha Edge (`public/art/osty_companion.webp`):** Re-keyed and eroded/despilled `osty_companion.webp` (lossless RGBA WebP) to eliminate all JPEG magenta/pink chroma-key fringe pixels (`0` strict magenta, `0` pink halo).

### Content v4.2.3 (User Playtest #3: Necrobinder Pet Osty Standee + Class-Specific Card Pools — OTA Only)
- **Necrobinder Pet Osty on Battlefield (`CombatScreen.tsx`, `styles.css`, `public/art/osty_companion.webp`):** Generated a bespoke Dark Paper Cardboard Osty skeletal-hand companion standee (`osty_companion.webp`) and rendered it beside the Hero whenever `ostyHp > 0`, complete with ground shadow, floating bob animation, live bone-HP badge, and clickable inspect popover.
- **Class-Specific Card Pools (`cards.ts`, `combat.ts`, `game.ts`, `engine.test.ts`):** Added `CLASS_ARCHETYPE_MAP` / `isCardInClassPool` so combat rewards (prioritizing class-matching cards from defeated enemy tables), treasure chests, and shops strictly offer cards from the selected character's class pool + colorless cards; added 45th Vitest test covering all 6 classes.

### Content v4.2.2 (User Playtest #2: Billowing Fog-of-War & Strict Zero-Preview POI Discovery — OTA Only)
- **Atmospheric Fog-of-War (`WorldMapScreen.tsx`, `styles.css`):** Replaced the flat `#19130e` fog rectangle with two layered, gently drifting billowing mist cloud patterns (`worldFogBanks` + `worldFogWisps`) and a multi-stop feathered lantern cutout (`fogSoftCutout`).
- **Strict Zero-Preview Discovery (`game.ts`, `WorldMapScreen.tsx`, `engine.test.ts`):** Removed the legacy adjacent-connection discovery leak in `isNodeDiscovered` and the proximity preview fallback in `WorldMapScreen.visibleNodes` so undiscovered enemies, chests, events, shops, and boss fog curtains never show preview icons until the player actually discovers them.

### Content v4.2.1 (User Playtest #1: Fix Orb Rectangular Background — OTA Only)
- **Transparent Floating Orbs (`styles.css`):** Removed legacy rectangular `.orb-lightning`/`.orb-frost`/`.orb-dark`/`.orb-plasma` background fills (and dead `.orb-slot-empty`/`.orb-medallion` rules) that were painting square gradient boxes behind the transparent hand-painted orb sprites; replaced with matching elemental `drop-shadow` auras on `.orb-sprite-img` and `background: transparent` on `.orb-crystal`.

### Content v4.2.0 (Round 3 Task #17: Sync Design Docs & `ART_AUDIT.md` — All 17 Round 3 Audit Items Complete! — OTA Only)
- **Design Docs & Art Audit Sync (`docs/gen_effect_order.md`, `docs/gen_ui.md`, `ART_AUDIT.md`):** Fixed Doom execution timing (end of owner's turn: Phase D for Player, Phase E for Enemy), fixed `onTakeDamage`/`Thorns`/`Flame Barrier` trigger rule (all enemy attacks, even blocked; Plated Armor strip on unblocked attack HP loss), synced all Round 3 mechanics (`Burn`, `Talk to the Hand`, `Artifact`, `Echo Form`/`Double Tap`/`Burst`/`Havoc`, `Time Warp`), removed obsolete CSS pill/emoji/"Planned" refs in `gen_ui.md`, and regenerated `ART_AUDIT.md` from live `CONTENT_REGISTRY` (`360` cards / `44` unique card art files, `48/48` unique enemy standees). Completes all 17/17 Round 3 Hostile Game Director items.

### Content v4.1.20 (Round 3 Task #16: Prune Dead `.panel-scroll`, Legacy `'ashen_vanguard'` Fallback & Unused Glossary Emojis — OTA Only)
- **Code & CSS Hygiene (`styles.css`, `ClassSelectScreen.tsx`, `glossary.ts`):** Removed dead `.panel-scroll` CSS rule, replaced legacy `'ashen_vanguard'` fallback in `ClassSelectScreen` with `'ironclad'`, and stripped all 66 unused emoji `icon:` properties (plus `icon?: string` from `GlossaryEntry`) in `glossary.ts`.

### Content v4.1.19 (Round 3 Task #15: Use `var(--font-display)` for WorldMap SVG Labels — OTA Only)
- **Typography Consistency (`WorldMapScreen.tsx`):** Replaced hardcoded `fontFamily="Georgia, serif"` on continental region titles and POI labels with `fontFamily="var(--font-display)"` (`Cinzel`).

### Content v4.1.18 (Round 3 Task #14: Clear Open Overlays on `onGoTitle` — OTA Only)
- **Title Screen Overlay Cleanup (`App.tsx`):** Reset `showDeck`, `pileView`, and `inspectEntry` inside `onGoTitle` so returning to the Title screen never leaves stale modal overlays visible.

### Content v4.1.17 (Round 3 Task #13: Fix Web Audio `lfoGain` Node Leak — OTA Only)
- **Web Audio Cleanup (`audio.ts`):** Stored `lfoGain` in `ambienceNodes` and disconnected it in `stopBonfireAmbience` so repeated Bonfire enter/leave cycles do not leak GainNodes.

### Content v4.1.16 (Round 3 Task #12: Telegraph Enemy Self-Buffs & Exhaust Soul-Farming Cards — OTA Only)
- **Intent Clarity & Balance (`enemies.ts`, `necrobinder.ts`, `cards.ts`, `engine.test.ts`):** Added `+3 Thorns` to `phantasmal_gardener`'s `Bramble Cloak` intent label and `+2 Str` to `boss_the_champ`'s `Defensive Stance` intent label; added `exhaust: true` (and updated card text) to `nb_harvest` and `soul_rend` to prevent infinite Soul-farming exploits; added 44th Vitest test.

### Content v4.1.15 (Round 3 Task #11: Optimize 60 FPS WorldMap Y-Sort & SVG Re-Diffing — OTA Only)
- **60 FPS WorldMap Depth Optimization (`WorldMapScreen.tsx`):** Memoized `activeBossNodes` and `sortedStaticDepthItems` (pre-sorting 3D landmarks + `visibleNodes` and pre-instantiating referentially stable `<ArchitecturalStructure3D />` elements) and inserted the hero via `O(log N)` binary search so 60 FPS walking no longer rebuilds/re-sorts 350+ objects or re-diffs landmark SVGs every frame.

### Content v4.1.14 (Round 3 Task #10: Gate WorldMap Keyboard Shortcuts Behind Open Modals — OTA Only)
- **Modal Keyboard Gating (`App.tsx`, `WorldMapScreen.tsx`):** Passed `modalOpen={showDeck || Boolean(pileView) || Boolean(inspectEntry)}` to `WorldMapScreen`, suppressing `WASD`/Arrows/`E`/`Enter`/`Space`/`M`/`Tab` shortcuts and clearing active movement keys/thumbstick while `DeckModal` or `InspectPopover` is open.

### Content v4.1.13 (Round 3 Task #9 Fix: DEV Mode Hostile Auto-Trigger Inside Locked Regions — OTA Only)
- **DEV Hostile Aggro Fix (`game.ts`, `engine.test.ts`):** Updated `updatePlayerPositionAction`'s hostile auto-trigger gate check to bypass `getBlockingRegionGate` in DEV mode (while still respecting explicit `lockedByBossId` locks), and extended test #43 to verify hostile combat triggers when walking onto an active enemy in a locked region in DEV mode.

### Content v4.1.12 (Round 3 Task #9: Allow DEV Mode to Walk Past Spectral Mist Region Gates — OTA Only)
- **DEV Free-Roam Gate Bypass (`game.ts`, `WorldMapScreen.tsx`, `engine.test.ts`):** Bypassed `getBlockingRegionGate` enforcement in both `updatePlayerPositionAction` (including bonfire auto-kindle) and `WorldMapScreen`'s 60 FPS movement loop when `gameMode === 'dev'`, while preserving strict Spectral Mist barriers in `normal` mode; added 43rd Vitest test.

### Content v4.1.11 (Round 3 Task #8: Fix `Echo Form`/`Double Tap`/`Burst` & `Havoc` Hook-Order Bugs — OTA Only)
- **Hook-Order & Choice Continuation (`combat.ts`, `types.ts`, `engine.test.ts`):** Fired pre/post card-play hooks per duplicated copy for `Echo Form`, `Double Tap`, and `Burst` (cancelling copy 2 cleanly if Time Warp or lethal effects end the turn on copy 1); preserved `cardDamageDelta`/`cardBlockDelta`, `applyPerPlayCardScaling`, and remaining duplicated copies across `resolveCombatChoice`; deferred `Havoc`'s sub-card post-hooks & scaling until its spawned `pendingChoice` resolves; added 42nd Vitest test.

### Content v4.1.10 (Round 3 Task #7: StS Combat Fidelity Fixes — Talk to the Hand, Artifact, Ward Talisman, Defect & Ward Text — OTA Only)
- **Combat Fidelity (`combat.ts`, `classes.ts`, `BonfireScreen.tsx`, `engine.test.ts`):** Updated `Talk to the Hand` to grant Block on every Attack hit even when blocked by enemy Block; added `talk_to_the_hand` and `corpse_explosion` to `DEBUFF_STATUSES` so `Artifact` blocks them; routed `ward_talisman` (`skill_gain_block`) through `gainPlayerBlock` so it triggers `Juggernaut`; documented Defect's Turn 2+ auto-channel Lightning passive in `classes.ts`; aligned Bonfire Ward description to `Poison & Bleed`; added 41st Vitest test.

### Content v4.1.9 (Round 3 Task #6: Add Missing `Flurry of Blows` Stance-Return Description — OTA Only)
- **Card Text Fidelity (`watcher.ts`, `engine.test.ts`):** Added explicit base (`Deal 4 damage...`) and upgraded (`Deal 6 damage...`) descriptions to `wa_flurry_of_blows` explaining that changing Stances returns it from the discard pile to hand; added 40th Vitest test.

### Content v4.1.8 (Round 3 Task #5: Enforce "No Rectangular Menus" Across All Remaining UI Components — OTA Only)
- **Hand-Cut / Deckled / Notched UI Overhaul (`styles.css`):** Converted all 13 remaining rectangular/pill UI components (`.relic-plaque-card`, `.waystone-medallion`, `.hearth-mode-sigil`, `.ember-altar-crest`, `.reliquary-header-bar`, `.victory-medallion`, `.toast-banner`, `.title-ota-corner`, `.atlas-mode-pill`, `.dev-debug-hud`, `.vessel-pick-btn`, `.lethal-badge`, `.status-btn`) to organic hand-cut `clip-path` silhouettes with `filter: drop-shadow(...)` and zero rectangular `border-radius` boxes.

### Content v4.1.7 (Round 3 Task #4: Authentic Player Doom Execution for Soul Nexus — OTA Only)
- **Player Doom Execution (`combat.ts`, `CombatScreen.tsx`, `glossary.ts`, `engine.test.ts`):** Implemented symmetric end-of-player-turn `Doom` execution (when `playerStatuses.doom >= state.hp`, bypassing Block/Intangible, mirroring enemy Doom), emitted `doom` VFX when enemies inflict Doom on the player, added a `DOOM` lethal warning badge on the hero plate when `doom >= hp`, updated the Doom glossary description, and added 39th Vitest test.

### Content v4.1.6 (Round 3 Task #3 Fix: Clean Burn Combat Log & Osty Interception Test — OTA Only)
- **Burn Log & Osty Coverage (`combat.ts`, `engine.test.ts`):** Removed duplicate/contradictory `Burn dealt` log line in `beginEnemyTurnPhase`, refined blocked Burn log wording (`Blocked Burn (X dmg absorbed)!`), and added Necrobinder Osty interception & log assertions to test #38.

### Content v4.1.5 (Round 3 Task #3: `Burn` Absorbed by Block, Osty & Intangible — OTA Only)
- **Authentic `Burn` Resolution (`combat.ts`, `engine.test.ts`):** Added `{ isBurn: true }` non-attack damage routing in `applyDamageToPlayer` so `Burn`/`Burn+` is absorbed by Block & Osty, clamped to `1` by Intangible, NOT amplified by Wrath/Vulnerable, and does NOT strip Plated Armor; added lethal stop guard to the end-of-turn hand penalty loop and 38th Vitest test.

### Content v4.1.4 (Round 3 Task #2: Authentic Time Eater `Time Warp` Turn End — OTA Only)
- **Authentic Time Warp (`combat.ts`, `CombatScreen.tsx`, `engine.test.ts`):** Updated `boss_time_eater`'s 12th-card `Time Warp` trigger to set `combat.forceEndTurn = true` (preventing 0-cost infinite bypasses and routing cleanly through sequential enemy turn choreography), updated the `Time Warp` badge inspect text, and added 37th Vitest test.

### Content v4.1.3 (Round 3 Task #1: Safe Boss Spacing at Region VI Summit — OTA Only)
- **Corrupt Heart Ambush Fix (`mapGen.ts`, `engine.test.ts`):** Repositioned `gl_bonfire_summit` `(2430, 2125)`, `gl_doormaker_gate` `(2425, 2010)`, and `gl_corrupt_heart` `(2315, 1935)` onto dry walkable plateau coordinates separated by `> 110` world units (well outside `BOSS_TRIGGER_RADIUS = 72` and landmark footprint clearance) so defeating Doormaker lets the player safely retreat to `Kiln of the Heart` before challenging `Corrupt Heart`; added 36th Vitest test.

### Content v4.1.2 (No Rectangular Menus Rule + Hand-Cut Altar Choices & Dropped Soul Bloodstain — OTA Only)
- **No Rectangular Menus Rule (`AGENTS.md`, `docs/gen_ui.md`):** Codified the local rule that no menu, folio, choice button, stat plaque, or bloodstain banner may be a plain rectangle — all menus must use hand-cut / deckled-parchment / notched-ribbon silhouettes.
- **Hand-Drawn Altar & Dropped Soul Overhaul (`styles.css`, `WorldMapScreen.tsx`, `OverlayScreens.tsx`):** Replaced rectangular `.event-folio`, `.event-choice-ribbon`, `.outcome-stat-tag`, `.map-node-popover`, `.rune-plaque-card`, and `.hud-bloodstain-inline` boxes with organic hand-cut deckled-parchment and pointed-ribbon silhouettes; replaced the map Bloodstain circle with a hand-inked crimson soul-flame sigil and wrapped the DeathScreen dropped-soul notice in a torn crimson ribbon scroll.

### Content v4.1.1 (Bonfire Attribute Hints: Plain-English Current Effect Descriptions — OTA Only)
- **Clear Attribute Effects (`BonfireScreen.tsx`):** Replaced cryptic `+x → +y` delta shorthand on Bonfire Level-Up attribute plaques and Ember Altar summary whispers with clear, plain-English descriptions of each attribute's current active effect (e.g., `"Start battle with 2 Strength (attacks deal 2 more damage)."`).

### Content v4.1.0 (Round 2 Task #18: Complete Round 2 Regression Suite — All 18 Round 2 Audit Items Complete! — OTA Only)
- **Full Round 2 Regression Coverage (`engine.test.ts`):** Added 35th Vitest test completing coverage across all Round 2 S0/S1/S2 fixes (Dash Block-before-Thorns & canonical effect-order checks for `Hemokinesis`, `Power Through`, `Leg Sweep`, `Prostrate`; Reward & Shop full-satchel auto-dismantle `+60 Souls`; and all 5 `REGION_GATE_BOSS` cross-region barrier connections). Completes all 18/18 Round 2 Hostile Game Director items.

### Content v4.0.23 (Round 2 Task #17: Track & Clear Remaining UI Timers on Unmount — OTA Only)
- **Timer Cleanup (`BonfireScreen.tsx`, `WorldMapScreen.tsx`):** Tracked all remaining `setTimeout` calls (`restTimerRef`, `levelTimerRef`, `panResetTimerRef`), cleared previous handles before rescheduling, and cleaned up all pending timers on unmount.

### Content v4.0.22 (Round 2 Task #16: Accessibility & Keyboard Focus Fixes — OTA Only)
- **Accessibility (`CombatScreen.tsx`, `styles.css`, `index.html`):** Moved `combat-choice-card-slot` click handler onto `<CardView />` directly to eliminate nested interactive elements and enable keyboard selection; added warm-gold `:focus-visible` focus rings for keyboard navigation; removed `user-scalable=no` and `maximum-scale=1.0` from `index.html`.

### Content v4.0.21 (Round 2 Task #15 Fix: Restore Circular Wax Stamp & `.status-btn` Cascade Order — OTA Only)
- **CSS Cascade Fix (`styles.css`):** Dropped superseded legacy rectangular properties from `.sold-wax-stamp` / `.sold-wax-stamp-inline` so the circular scalloped crimson wax stamp wins cleanly, and placed `.status-tag` before `.status-btn` so `.status-btn`'s `2px 5px` hit-target padding is preserved.

### Content v4.0.20 (Round 2 Task #15: Dead CSS Pruning & Duplicate Selector Consolidation — OTA Only)
- **CSS Hygiene (`styles.css`):** Pruned 71 verified-unused legacy CSS rules and consolidated 37 duplicate top-level selector blocks (preserving exact CSS cascade precedence), trimming `styles.css` from 4,984 to 4,152 lines (-16 KB raw).

### Content v4.0.19 (Round 2 Task #14: Design Docs Sync & Legacy `artMap.ts` Cleanup — OTA Only)
- **Docs & Art Hygiene (`docs/gen_effect_order.md`, `docs/gen_ui.md`, `artMap.ts`):** Synced `gen_effect_order.md` and `gen_ui.md` with all v4.x mechanics (Orbs, Stars, Osty, Divinity, Intangible, Buffer, Artifact negative stats, Enemy Thorns, Choked, Vault, Conclude choreography, Time Eater/Heart counters, 2.5D free-roam Spectral Mist barriers, Shop Purify, 58 SVG status sigils), and pruned 10 orphaned legacy prototype entries (`sunken_crypt`, `hollow_thief`, and 8 dead prototype enemy IDs) from `artMap.ts`.

### Content v4.0.18 (Round 2 Task #13 Fix: RewardScreen Full-Satchel Auto-Dismantle Badge — OTA Only)
- **RewardScreen Full-Satchel Badge (`OverlayScreens.tsx`):** Rendered `Satchel Full — Auto-Dismantled (+✦ {dismantledForSouls} Souls)` in `RewardScreen` when `r.relicMergeInfo?.dismantledForSouls` is set, completing full-satchel parity across Event, Shop, and Combat Reward screens.

### Content v4.0.17 (Round 2 Task #13: Accurate Full-Satchel Relic Auto-Dismantle Messaging — OTA Only)
- **Full-Satchel Messaging (`types.ts`, `game.ts`, `OverlayScreens.tsx`, `engine.test.ts`):** Propagated `dismantledForSouls` into `EventOutcomeDetails.relicMergeInfo` (and `RewardState.relicMergeInfo`), updated `gain_relic_curse`, `buyShopItem`, and `EventScreen` to accurately report `Satchel Full — Auto-Dismantled (+60 Souls)` and `soulsDelta` instead of `"Stored in Satchel"` when the 24-slot relic stockpile is full; added 34th Vitest test.

### Content v4.0.16 (Round 2 Task #12: Memoized Fog-of-War, Spectral Mist Gate Barriers & Biome Ember Tints — OTA Only)
- **WorldMap & Atmosphere (`WorldMapScreen.tsx`, `App.tsx`):** Memoized static `exploredFog` mask circles (`useMemo` on `[state.exploredFog]`) so 60 FPS hero walking only updates the single live hero lantern cutout; added glowing violet **Spectral Mist** barriers across all 6 locked region passes (vanishing once the gate boss is cleared); wired real `mapGen.ts` biome IDs (`exordium_outskirts`, `overgrown_undercroft`, `sunken_city`, `hive_and_gloam`, `beyond_citadel`, `glory_abyssal_heart`) to `EmberCanvas` tints.

### Content v4.0.15 (Round 2 Task #11: Load Real `Cinzel` & `Crimson Pro` Fonts — OTA Only)
- **Typography (`index.html`, `styles.css`):** Loaded `Cinzel` (600/700/800) and `Crimson Pro` (400/600/700/italic) via non-blocking `display=swap` stylesheet with graceful offline serif fallback (`Palatino Linotype` / `Georgia`), and defined `--font-body: var(--font-ui)` in `:root` so all 4 `--font-body` rules resolve to `Crimson Pro`.

### Content v4.0.14 (Round 2 Task #10: Complete SVG Status Sigils & Zero Combat Emojis — OTA Only)
- **Full SVG Status & Keyword Sigils (`GameIcons.tsx`, `glossary.ts`, `CombatScreen.tsx`, `combat.ts`):** Added custom Dark Paper SVG sigils for all 21 remaining `StatusId`s (`mantra`, `devotion`, `mark`, `intangible`, `wraith_form`, `artifact`, `forge`, `dark_embrace`, `rushdown`, `accuracy`, `fan_of_knives`, `burst`, `curiosity`, `deva`, `fasting`, `no_draw`, `retain_hand`, `combust`, `berserk`, `choked`, `tesla_coil`) plus card keywords (`exhaust`, `retain`, `ethereal`, `innate`), replaced raw glossary emojis in `.keyword-callout-chip` with `<StatusSigilIcon />`, and removed raw `🛡` emojis from `combat.ts` log messages.

### Content v4.0.13 (Round 2 Task #9: Boss Mechanic Counters in Combat UI — OTA Only)
- **Boss Mechanic Badges (`CombatScreen.tsx`, `styles.css`):** Rendered live clickable `Time Warp` (`X/12` rotating clock dial, pulsing gold at `>= 10`) on `boss_time_eater`'s enemy plate and `Invincible` (`remaining/200` fill-bar cap meter) on `boss_corrupt_heart`'s enemy plate with detailed inspect popovers.

### Content v4.0.12 (Round 2 Task #8: Combat Engine Edge Cases — OTA Only)
- **Combat Fidelity (`combat.ts`, `classes.ts`, `relics.ts`, `engine.test.ts`):** Updated `All for One` (`fetch_zero_cost_discard`) to check dynamic `getEffectiveCardCost === 0` (`Streamline`, `Sands of Time`, `Eviscerate`, `Blood for Blood`); returned `Flurry of Blows` from discard on Divinity end-of-turn exit; extracted shared `applyCardPlayPreHooks`/`applyCardPlayPostHooks` so `Havoc` fires card-play hooks (`After Image`, `Choke`, `Rage`, `Pain`, `Curiosity`, `Beat of Death`, `Time Warp`, relics), enforces play restrictions, and triggers per-play scaling (`Rampage`/`Glass Knife`/`Steam Barrier`); gated `Regen` Turn 1 tick to `state.hp < state.maxHp` so full-HP Turn 1 never wastes a stack; added lethal-Thorns stop guard to `spend_stars_damage`; clarified Defect 3 Orb Slots and Necrobinder 10 base Osty HP in `classes.ts` & `relics.ts`; added 33rd Vitest test.

### Content v4.0.11 (Round 2 Task #7 Fix: Live Preview for `Bane` Second Hit — OTA Only)
- **Live Preview Fix (`combat.ts`, `engine.test.ts`):** Updated `damage_if_status` in `computeLiveCardMetrics` to also replace the second damage number in `Bane`'s live card description when Strength/Weak/Vulnerable/Wrath/Divinity modify damage; added assertion in test #32.

### Content v4.0.10 (Round 2 Task #7: 10 Authentic StS 1+2 Cards & 6 Effect-Order Fixes — OTA Only)
- **Authentic StS 1+2 Cards (`types.ts`, `cards.ts`, `combat.ts`, `cards/*.ts`, `engine.test.ts`):** Implemented authentic `Signature Move` (`requireOnlyAttackInHand`), `Wallop` (`damage_gain_unblocked_block`), `Spirit Shield` (`block_per_hand_card`), `Sever Soul` (`exhaust_non_attacks`), `Escape Plan` (`draw_and_block_if_skill`), `Endless Agony` (duplicates into hand on draw), `Catalyst+` (3× Poison), `Bane` (double-hit if Poisoned), `Bouncing Flask` (3/4 random Poison bounces), and `Meteor Strike` (5 Energy).
- **Canonical Effect Ordering:** Fixed reversed effect execution order on `Hemokinesis` (HP loss before damage), `Iron Wave` & `Dash` (Block before damage, absorbing Thorns), `Power Through` (Wounds before Block), `Leg Sweep` (Weak before Block), and `Prostrate` (Mantra before Block); added 32nd Vitest test.

### Content v4.0.9 (Round 2 Task #6 Fix: Shop Purify Confirm Button Styling — OTA Only)
- **CSS Class Fix (`OverlayScreens.tsx`):** Replaced undefined `btn-danger` class on the Shop Purify confirmation button with `btn btn-crimson` so it renders with the styled crimson ritual button from `styles.css`.

### Content v4.0.8 (Round 2 Task #6: Shop Card Purification Ritual — OTA Only)
- **Shop Card Purification (`game.ts`, `OverlayScreens.tsx`, `App.tsx`, `engine.test.ts`):** Implemented `purifyCardAtShop` (honoring `shop.purifyCost`, single-use `shop.purifyUsed`, 5-card minimum deck floor, escalating `purifiesUsed`, and `hollowing_curse` removal), refreshed `purifyCost` on shop revisit, added an Ash-Purification service & open-stage deck-burn ritual to `ShopScreen`, and added 31st Vitest test.

### Content v4.0.7 (Round 2 Task #5: 400ms Lethal Hit Pause During Enemy Turn Choreography — OTA Only)
- **Enemy-Turn Lethal Hold (`App.tsx`):** Added `commitStepWithLethalHold` across Phase D (`beginEnemyTurnAction`), Phase E (`resolveEnemyStepAction`), and Phase F (`finishEnemyTurnAction`) so `screen: 'combat'` stays mounted for 400ms (200ms in Fast Mode) whenever enemy attacks, Poison, Doom, Burn/Regret, or start-of-turn effects end combat, allowing final hit VFX and crumple animations to visibly land before transitioning to Reward/Death (with `persistRunNow` normalizing any mid-hold save).

### Content v4.0.6 (Round 2 Task #4: Route `Conclude` Through Sequential Enemy Turn Choreography — OTA Only)
- **Deferred `forceEndTurn` Choreography (`combat.ts`, `App.tsx`, `engine.test.ts`):** Stopped calling synchronous `endPlayerTurn` inside `finalizePlayedCard` when `Conclude` (`wa_conclude`) sets `forceEndTurn`; locked further card plays while `forceEndTurn` is pending, cleared `forceEndTurn` in `beginEnemyTurnPhase` (and on lethal victory/death), and wired `App.tsx` (`onPlayCard` & `onResolveChoice`) to trigger the full telegraphed sequential `runSequentialEnemyTurn` choreography after a 280ms slash beat; added 30th Vitest test.

### Content v4.0.5 (Round 2 Task #3: Intangible Clamp in `previewEnemyIntentDamage` — OTA Only)
- **Accurate Intangible Intent Previews (`combat.ts`, `engine.test.ts`):** Clamped `previewEnemyIntentDamage` to `1` when `playerStatuses.intangible > 0` (after Wrath/Vulnerable, preserving `0`-damage hits and multi-hit counts) so enemy intent badges and hero lethal-danger slices match actual `applyDamageToPlayer` damage under `Wraith Form` / `Pale Decree`; added 29th Vitest test.

### Content v4.0.4 (Round 2 Task #2 Fix: Atomic `Malaise+` `xBonus` vs Artifact — OTA Only)
- **Atomic `Malaise+` (`types.ts`, `silent.ts`, `combat.ts`, `engine.test.ts`):** Added `xBonus` on `apply_status` so `Malaise+` applies `-(X+1)` Strength and `+(X+1)` Weak in 2 atomic debuff steps (matching StS Artifact consumption: 1 Artifact blocks all `-(X+1)` Strength, 2 Artifact blocks both); added Vitest coverage for `Malaise+` vs Artifact and non-Artifact `Dark Shackles` end-of-turn restore.

### Content v4.0.3 (Round 2 Task #2: Artifact Blocks Negative Stat Debuffs & Coupled Piercing Wail/Dark Shackles — OTA Only)
- **Authentic Artifact Debuff Blocking (`combat.ts`, `types.ts`, `silent.ts`, `colorless.ts`, `engine.test.ts`):** Updated `addStatus` so `Artifact` blocks negative `strength`/`dexterity`/`focus_orb` debuffs (`Disarm`, `Malaise`, `Hyperbeam`, `Piercing Wail`, `Dark Shackles`), added `fasting` and `choked` to `DEBUFF_STATUSES`, and introduced coupled `temp_strength_down` for `Piercing Wail` and `Dark Shackles` so Artifact blocking `-Strength` never grants permanent `+Strength`; added 28th Vitest test.

### Content v4.0.2 (Round 2 Task #1 Fix: Lethal-Thorns Multi-Hit Stop & No Lifesteal/Feed Resurrection — OTA Only)
- **Lethal-Thorns Guards (`combat.ts`, `engine.test.ts`):** Added `state.hp <= 0` stop guards to all multi-hit and AoE attack loops (`Finisher`, `Barrage`, `Fiend Fire`, `Sword Boomerang`, `Rip and Tear`, `Thunder Strike`, `Bowling Bash`, `Blizzard`, `Brilliance`, `damage_on_kill`) and guarded `lifesteal` (`Reaper`) and `damage_on_kill` (`Feed`) with `state.hp > 0` so lethal enemy Thorns never continues hitting or resurrects a dead player; expanded Vitest coverage for non-Attack Orb damage and lethal Reaper vs Thorns.

### Content v4.0.1 (Round 2 Task #1: Enemy Thorns Retaliation — OTA Only)
- **Enemy Thorns (`combat.ts`, `engine.test.ts`):** Implemented authentic StS enemy `thorns` retaliation in `applyDamageToEnemy` for all thorny enemies (`boss_guardian`, `phantasmal_gardener`, `spiny_toad`, `boss_doormaker`) — fires on every Attack hit, absorbed by Block/Osty/Intangible/Buffer, never amplified by Wrath/Vulnerable, never strips Plated Armor, never triggers player Thorns loops, and stops multi-hit attacks if fatal; added 27th Vitest test.

### Content v4.0.0 (Task #16: Release Default `'normal'` Fog-of-War Mode — All 16 Audit Items Complete! — OTA Only)
- **Release Mode Default (`game.ts`, `engine.test.ts`):** Switched `createNewRun` (and legacy-save fallback in `deserializeSave`) to start in `'normal'` Fog-of-War exploration mode by default while keeping `DEV` mode 1-click toggleable via the TopHud Lantern toggle (`toggleGameModeAction`). Completes all 16 S0/S1/S2 quality & engineering tasks in `todo.md`.

### Content v3.9.16 (Task #15: Code-Split Vite Bundle Under 500 KB Chunk Threshold — OTA Only)
- **Vite Bundle Code-Splitting (`vite.config.ts`):** Added `rollupOptions.output.manualChunks` splitting `vendor`, `game-data`, `game-engine`, and `index` UI chunks so every JS chunk builds cleanly well under the 500 KB threshold with zero chunk-size warnings.

### Content v3.9.15 (Task #14 Fix: Unified Self-Contained `.toast-banner` & Remaining `.card-type-plaque` Removal — OTA Only)
- **CSS Fix (`styles.css`):** Restored `position: fixed`, `left: 50%`, `transform: translateX(-50%)`, `z-index: 80`, `padding: 6px 16px`, and `font-size: 12px` directly into the single unified `.toast-banner` rule and removed the remaining dead `.card-type-plaque` rules.

### Content v3.9.14 (Task #14: Dead CSS Pruning, Selector Deduplication & Live `ART_AUDIT.md` Sync — OTA Only)
- **CSS Hygiene (`styles.css`):** Pruned unused legacy CSS rules (`.bonfire-drawer`, `.inspect-card`, `.tab-bar`, `.bonfire-stage-panel`, `.attr-row`, `.relic-grid`, dead pre-illustrated `.card-cost`/`.card-banner`/`.card-title`/`.card-art-frame`/`.card-art-img` blocks, and superseded duplicate `.toast-banner`).
- **Art Audit Sync (`ART_AUDIT.md`):** Regenerated `ART_AUDIT.md` directly from live `CONTENT_REGISTRY` + `artMap.ts`, accurately reflecting 48/48 unique bespoke enemies (0 shared) and 360 cards across 44 art files.

### Content v3.9.13 (Task #13: Persisted Mute Setting & Enriched Web Audio SFX — OTA Only)
- **Persisted Mute (`audio.ts`):** Persisted `muted` state in `localStorage` (`soulslay_muted_v1`) across reloads and stopped active ambience immediately upon muting.
- **Distinct Web Audio SFX & Bonfire Ambience (`audio.ts`, `CombatScreen.tsx`, `App.tsx`):** Added distinct synthesized SFX for `orb_channel`, `orb_evoke`, `stance`, and `doom`, plus a gentle warm Bonfire hearth ambience loop (`startBonfireAmbience` / `stopBonfireAmbience`) automatically started/cleaned up on the Bonfire screen.

### Content v3.9.12 (Task #12 Fix: Modal-Aware Combat Hotkeys, Escape Modal Close & Key-Repeat Guard — OTA Only)
- **Overlay Modal Hotkey Guard (`App.tsx`, `CombatScreen.tsx`):** Passed `modalOpen={showDeck || Boolean(pileView) || Boolean(inspectEntry)}` to `CombatScreen` so `1–9`/`E`/`Space` never fire behind open modals, wired `Escape` in `App.tsx` to close the topmost modal (`InspectPopover` → `PileModal` → `DeckModal`), and ignored `e.repeat` so holding a number key never chain-plays shifting cards.

### Content v3.9.11 (Task #12: Combat Keyboard Shortcuts & SVG Floating VFX Icons — OTA Only)
- **Combat Keyboard Shortcuts (`CombatScreen.tsx`):** Added `1`–`9`/`0` hand card select/play (auto-plays self/AOE/single-target cards or selects targetable cards on first press, fires energy shake if unplayable), `E`/`Space` to End Turn, and `Escape` to cancel selection or skip optional choice modals.
- **Zero Hardcoded Emojis in Combat (`CombatScreen.tsx`):** Replaced all remaining raw OS emojis (`☠`, `🛡`, `♥`, `✨`, `✦`) in floating VFX numbers, lethal warnings, and enemy status intents with crisp `SkullIcon`, `ShieldIcon`, `HeartIcon`, `SoulFlameIcon`, and `StatusSigilIcon` SVGs.

### Content v3.9.10 (Task #11 Fix: Normalize Held Lethal-Combat Saves Against Softlock — OTA Only)
- **Lethal-Hold Save Normalization (`App.tsx`, `game.ts`, `engine.test.ts`):** Normalized any held post-combat state (`screen === 'combat'` with `combat.result !== 'ongoing'`) to `'reward'` / `'death'` in both `persistRunNow` and `deserializeSave` so exiting or reloading during the 400ms dramatic lethal-hit pause can never softlock a save file.

### Content v3.9.9 (Task #11: Safe Async `onEndTurn` Live-Ref Steps & Full Timer Cleanup — OTA Only)
- **Async Combat Turn Safety (`App.tsx`):** Replaced stale closed-over `gameState` steps in `onEndTurn`, `onPlayCard`, and `onResolveChoice` with `latestGameStateRef` + `runLiveStep` so concurrent HUD toggles (`gameMode`, toasts) are never overwritten; tracked all `setTimeout`s (`scheduleTimer` / `waitTracked`) and cleared them on unmount.
- **VFX Timer Cleanup (`CombatScreen.tsx`):** Routed all 9 VFX, drag-click-suppress, and energy-shake `setTimeout`s through tracked `scheduleTimer` with unmount cleanup so zero timers fire after leaving combat.

### Content v3.9.8 (Task #10 Fix: Shared `openTreasureNode` for Cursed Key & Ember Prism Per-Level Block — OTA Only)
- **Relic Fidelity Fixes (`game.ts`, `combat.ts`, `engine.test.ts`):** Extracted shared `openTreasureNode` helper so `cursed_key` triggers identically on both `interactWithNodeAction` and `moveToNode` (and never when unequipped); fixed `ember_prism` (`start_energy_and_block`) to compute `getRelicLevel(inst.copies) * 6` matching its `+6 Block per level` description across Lv.1–Lv.5.

### Content v3.9.7 (Task #10: Authentic Boss Relic Drawbacks, Slaver's Collar Dual Stats & Unique Relic Effects — OTA Only)
- **Boss Relic Drawbacks (`relics.ts`, `combat.ts`, `game.ts`):** Restored authentic StS drawbacks for `philosophers_stone` (all enemies start combat with +1 Strength) and `cursed_key` (opening a Treasure chest adds a Curse to the deck with a toast warning); fixed `slavers_collar` to grant BOTH `+val` Strength and `+val` Dexterity (`start_strength_and_dexterity`).
- **Differentiated Overlapping Relics (`relics.ts`, `combat.ts`, `engine.test.ts`):** Gave distinct mechanics to `ashen_ring` (Regen), `iron_bulwark` (Metallicize), `cinder_blade` (AOE Bleed), `scholars_lens` (Orb Focus), `thorn_crown` (Plated Armor), and `ember_prism` (+Energy & +Block), plus 26th Vitest regression test.

### Content v3.9.6 (Task #9 Fix: Keep Cathedral & Forest Arch Landmarks on Solid Land — OTA Only)
- **Land-Footprint Fix (`landmarks.ts`, `engine.test.ts`):** Shifted `s3d_gl_cathedral` (`2240, 1950`) onto the Golden Plateau Island and `s3d_un_arch_w` (`785, 716`) onto Overgrown Undercroft forest terrain (preserving `y < POI.y` backdrop Y-sorting and `>= 72` POI clearance), and added `isWorldPointWalkable` assertion for all 20 landmarks in Vitest.

### Content v3.9.5 (Task #9: 3D Landmark Backdrop Clearance & Zero POI Overlap — OTA Only)
- **Architectural Landmark Clearance (`landmarks.ts`, `LandmarkStructure3D.tsx`, `mapGen.ts`):** Extracted `CONTINENT_3D_STRUCTURES` into headless `engine/landmarks.ts` and offset all 20 3D cardboard landmarks `-76` world units north behind their associated Boss/Shop/Bonfire/Minion POIs so props frame standees as Paper Mario backdrops without overlapping standee bases; enforced `LANDMARK_FOOTPRINT_CLEARANCE` in dense POI generation so seeded encounters never spawn inside architectural footprints.
- **Automated Regression Guard (`engine.test.ts`):** Added 25th Vitest test verifying every 3D landmark across multiple seeds maintains clean footprint clearance from all ~200 map POIs.

### Content v3.9.4 (Task #8 Fix: Multi-Tag Plaque Clearance, Skill/Power Tag Contrast & Unblockable Preview — OTA Only)
- **Plaque Layout & Contrast (`CardView.tsx`, `styles.css`):** Widened `.illus-type-label` (`left/right: 18%`) and added `.has-tags` compact typography (`6.2px`, `5.4px` under `max-height: 500px`) so multi-tag cards (`ATTACK INN·EXH`, `SKILL RET·EXH`) never clip at any card width; darkened `.illus-tag-hint` to `#7a3e00` on light Skill/Power plaques for crisp readability.
- **Unblockable Damage Live Preview (`combat.ts`):** Included `unblockable` in `computeLiveCardMetrics` damage substitution so `nb_spectral_lance` and `rg_radiant_lance` show live boosted/nerfed damage numbers.

### Content v3.9.3 (Task #8: Multi-Number Context-Aware Card Highlighting & Full Keyword Tag Hints — OTA Only)
- **Context-Aware Multi-Number Highlighting (`CardView.tsx`):** Replaced naive single-integer description highlighting with `tokenizeCardDescription`, coloring BOTH live Damage and live Block numbers independently (`num-boost`/`num-nerf`) strictly next to `damage`/`dmg` or `Block` so dual-stat cards (`Iron Wave`, `Dash`, `Wallop`, `Just Lucky`) highlight accurately without mis-coloring draw/status counts.
- **Complete Keyword Tag Hints (`CardView.tsx`, `engine.test.ts`):** Added `getCardTagHints` rendering all active card flags (`INN`, `ETH`, `RET`, `EXH`, `+N`) joined cleanly (`INN·EXH`, `RET·EXH`) without dropping tags, plus 24th Vitest test.

### Content v3.9.2 (Task #7 Fix: Chained Duplicated Havoc + Choice Ordering & Early Defeat Return — OTA Only)
- **Chained Havoc + Choice Ordering (`types.ts`, `combat.ts`, `engine.test.ts`):** Queued `exhaust_card_instance` directly in `remainingSteps` after each Havoc sub-card's effects and preserved `nextChoice.remainingSteps` / metadata in `resolveCombatChoice` so `Echo Form` / `Burst` + `Havoc` hitting consecutive choice cards (e.g. two `Burning Pact`s) resolves and exhausts each card in exact order; added early return if `Combust` kills the player; added Vitest regression test.

### Content v3.9.1 (Task #7 Fix: Havoc Multi-Step/Power, Lethal Combust & Double-Play Scaling — OTA Only)
- **Combat Fidelity Fixes (`types.ts`, `combat.ts`, `engine.test.ts`):** Fixed `ic_havoc` pausing cleanly on multi-step `CombatChoice` cards (e.g. `Burning Pact`) and removing played `Power` cards from play without exhausting them; added `checkCombatEnd` right after `Combust` and Orb passives in `beginEnemyTurnPhase` so lethal `Combust` wins before `Burn`/`Regret` triggers; applied per-play dynamic scaling (`Rampage`, `Glass Knife`, `Streamline`, `Steam Barrier`) per play iteration so `Echo Form` / `Double Tap` / `Burst` scale twice.

### Content v3.9.0 (Task #7: 15 Authentic StS 1+2 Cards & 7 Per-Instance Dynamic Scaling Cards — OTA Only)
- **Per-Instance Combat Scaling (`types.ts`, `combat.ts`, `CardView.tsx`):** Added `getEffectiveCardCost` and per-instance combat deltas (`combatCostDelta`, `combatDamageDelta`, `combatBlockDelta`, `hpLostCountThisCombat`) so `Blood for Blood`, `Eviscerate`, `Streamline`, `Sands of Time`, `Rampage`, `Glass Knife`, and `Steam Barrier` dynamically scale in combat and display live discounted energy costs on the Energy Gem Medallion.
- **15 Authentic StS 1+2 Card Mechanics (`combat.ts`, `ironclad.ts`, `silent.ts`, `defect.ts`, `watcher.ts`, `glossary.ts`):** Implemented real mechanics for `Havoc` (play top of draw & exhaust), `Combust` (EOT -1 HP + AOE damage), `Second Wind` (exhaust all non-Attacks for Block), `Sentinel` (+2/+3 Energy when exhausted), `Berserk` (+1 Energy/turn), `Choke` (enemy loses 3/5 HP per card played this turn), `Fan of Knives` (Shivs hit ALL enemies), `Shadowmeld` (double Block), `Compile Driver` (draw per unique Orb), `Chaos` (channel random Orb), `Tesla Coil` (channel Lightning/turn), `Bowling Bash` (hit once per enemy), `Vault` (skip enemy turn for an extra player turn), `Wish` (interactive 3-way `CombatChoice`), and `Judgment` (execute enemy at <=30/40 HP).
- **Automated Verification (`engine.test.ts`):** Added 23rd Vitest test exercising all 15 cards and per-instance dynamic scaling mechanics.

### Content v3.8.2 (Task #6 Fix: Guard `interactWithNodeAction` Against Non-Map Screens — OTA Only)
- **Combat-Transition Guard (`game.ts`, `App.tsx`, `engine.test.ts`):** Added `if (prevState.screen !== 'map') return prevState;` in `interactWithNodeAction` and `prev.screen === 'map'` in `handleInteractNode` so flushing `heroPosRef` before interacting can never overwrite an aggroed `'combat'` state, plus Vitest regression assertion.

### Content v3.8.1 (Task #6 Fix: Flush Autosave on Title, Non-Map Immediate Save & Walk-Interact Sync — OTA Only)
- **Autosave Integrity (`App.tsx`):** Added `flushPendingSave()` invoked on `onGoTitle`, `beforeunload`, and `visibilitychange`, and restricted 1.5s debouncing strictly to `screen === 'map'` routine walking so every non-map action (relic equip, card upgrade/purify, event choice, bonfire rest, combat turns) saves immediately.
- **Teleport-Sync & Interact Range Sync (`WorldMapScreen.tsx`):** Raised teleport-sync threshold from `dist > 45` to `dist > 120` (clearing 48-unit walk commit spacing) and added `triggerInteract` to flush live `heroPosRef` before `onInteractNode` so NORMAL-mode `[E]`/click interactions never miss on border ranges.

### Content v3.8.0 (Task #6: Eliminate Walk-Loop Clone, Autosave & Re-Render Jank — OTA Only)
- **Smart Debounced Autosave & Stable Callbacks (`App.tsx`):** Replaced per-update synchronous `localStorage.setItem` with immediate saves on discrete milestones (screen, souls, HP, level, deck, relics, bonfire, battles/bosses, bloodstain) and 1.5s debounced saves during free-roam walking (with `beforeunload` / `visibilitychange` flush); wrapped `handleMovePosition` and `handleInteractNode` in `useCallback` so `WorldMapScreen`'s `requestAnimationFrame` loop never tears down on re-render.
- **Zero Deep-Clone Free-Roam & Bounded Spatial `exploredFog` (`game.ts`):** Refactored `updatePlayerPositionAction` to use structural sharing on routine walk steps (deep-cloning only when entering combat) and deduplicated `exploredFog` across the entire trail (`FOG_CIRCLE_MIN_SPACING = 64`, capped at `MAX_EXPLORED_FOG_CIRCLES = 1200`).
- **Map Render Optimizations (`WorldMapScreen.tsx`):** Memoized the 5K atlas tile backdrop, HUD node counters, and 32px-cell-quantized `visibleNodes`, and raised routine walk-commit spacing from 18 to 48 world units (still committing immediately on POI discovery, bonfire kindling, bloodstain recovery, or hostile aggro).

### Content v3.7.9 (Task #5 Fix: Cross-Border Hostile Aggro Gate Guard — OTA Only)
- **Cross-Border Aggro Guard (`game.ts`, `engine.test.ts`):** Updated `updatePlayerPositionAction`'s hostile auto-trigger loop to use `getBlockingGateForNode(state, node)` so players standing on open terrain beside a sealed region border cannot aggro elites/bosses inside the sealed region; added regression tests for both border-adjacent bonfire auto-kindle and cross-border hostile aggro.

### Content v3.7.8 (Task #5 Fix: Border POI/Bonfire Gate Bypass Guards & 60 FPS Wall-Spam Fix — OTA Only)
- **Sealed Border POI & Bonfire Enforcement (`game.ts`):** Added shared `getBlockingGateForNode` helper applied to `getNearbyInteractableNode`, `interactWithNodeAction` (`bonfire | shop | event | treasure`), `fastTravelToBonfire`, and `updatePlayerPositionAction` bonfire auto-kindling so players cannot interact, auto-kindle, or teleport across sealed region borders in `'normal'` mode.
- **Map Walk-State Fix (`WorldMapScreen.tsx`):** Fixed `step.moved || nextWalking !== cur.walking || facingLeft !== cur.facingLeft` so holding movement against a wall or sealed border stops cleanly without 60 FPS `setHeroPos` re-render spam or stuck walk animation.

### Content v3.7.7 (Task #5: Free-Roam Region Gate Enforcement & Real Region-Seal Unlock Banners — OTA Only)
- **Free-Roam Region Gate Locks (`mapGen.ts`, `game.ts`, `WorldMapScreen.tsx`):** Added `REGION_GATE_BOSS` and `getBlockingRegionGate(state, x, y)` enforced both in `updatePlayerPositionAction` (authoritative engine check + parchment toast) and in the 60 FPS `WorldMapScreen` movement loop (smooth axis-sliding along sealed borders without snapback), plus normal-mode bonfire teleport gate checks.
- **Removed Dead Shortcut Banners (`mapGen.ts`, `combat.ts`, `types.ts`, `OverlayScreens.tsx`):** Removed legacy v1.4 graph `unlocksShortcut` / `shortcutUnlockedLabel` metadata and replaced it with accurate `regionUnlockedLabel` spoils banners when defeating region gate bosses (`The Guardian`, `Vantom`, `Bronze Automaton`, `The Insatiable`, `Time Eater`, `Doormaker`).
- **Automated Regression Guard (`engine.test.ts`):** Added 21st Vitest test verifying free-roam region blocking, normal-mode bonfire gate blocking, `regionUnlockedLabel` on gate boss kill, and unsealed traversal afterward.

### Content v3.7.6 (Task #4 Fix: Top-Center Clickable Responsive Toast Ribbon — OTA Only)
- **Toast Banner Polish (`styles.css`):** Moved `.toast-banner` to `top: 52px; bottom: auto;` (clearing `.top-hud`, map bottom nav, and combat hand), restored `pointer-events: auto; cursor: pointer;` for click-to-dismiss, and added `max-width: min(560px, calc(100vw - 32px)); white-space: normal; text-align: center;` for narrow viewports.

### Content v3.7.5 (Task #4: Visible Parchment Toast Banner Wired in App — OTA Only)
- **Gameplay Toast Notifications (`App.tsx`):** Rendered `gameState.toast` via `.toast-banner` (`role="status"`, click-to-dismiss) so all 25+ gameplay/error whispers (Bonfire lit, Bloodstain reclaimed, insufficient Souls, DEV/FOG mode toggle, Relic dismantled) now appear cleanly on screen.

### Content v3.7.4 (Task #3 Fix: Single-Fire Energy Shake & Enemy-Turn Guard — OTA Only)
- **CombatScreen Fix (`CombatScreen.tsx`):** Removed duplicate `triggerEnergyShake()` from `handleCardPointerDown` (keeping `if (!playable) return;`) and added `if (enemyTurnBusy) return;` guard in `onClick` so clicking unplayable cards fires feedback once and never during enemy turns.

### Content v3.7.3 (Task #3: Unplayable Card Hover, Keyword Callouts & Energy-Shake Restored — OTA Only)
- **CardView Interactive Hover Fix (`CardView.tsx`):** Replaced HTML `disabled` on unplayable cards with `aria-disabled={!playable || r.unplayable}` so hovering `Burn`/`Void`/`Pain`/out-of-energy cards now shows keyword callouts and clicking an out-of-energy card triggers `triggerEnergyShake()` feedback.

### Content v3.7.2 (Task #2: Fixed 4 Broken Roaming Elite Enemy IDs — OTA Only)
- **Map Elite Pool Fix (`mapGen.ts`, `engine.test.ts`):** Replaced 4 non-existent roaming elite IDs (`three_sentries`, `gremlin_leader`, `slavers_taskmaster`, `reptomancer`) that silently fell back to an Act I Cultist with valid bespoke-art elites (`sentry_construct`, `skulking_colony`, `taskmaster`, `spire_shield_spear`), and added a Vitest guard verifying 100% of all `node.enemyIds` across the generated map exist in `CONTENT_REGISTRY.enemies`.

### Content v3.7.1 (Task #1: v3.7.0 Event Contrast, Medallion Alignment, Stance SVG & Choice Ribbon Fixes — OTA Only)
- **QA Polish (`OverlayScreens.tsx`, `CombatScreen.tsx`, `GameIcons.tsx`, `styles.css`):** Fixed light-on-light contrast inside resolved `.event-folio` (`event-outcome-text`, dark badge `.outcome-stat-tag`, dark `.relic-plaque-card`, darkened `ShrineIcon`, removed `!important` hacks); fixed `.vessel-pick-btn` horizontal circular medallion alignment, active bottom border, and compact media query; routed Player Stance `.status-btn` through `StatusSigilIcon` with `inline-flex` vertical alignment; fixed `.combat-choice-confirm-btn` `clip-path` drop-shadow/border truncation.

### Content v3.7.0 (Anti-Officeware Round 2 Overhaul: SVG Status Sigils, Open Bonfire Stages, Vellum Event Codex & Star Medallion — OTA Only)
- **Unified Hand-Inked SVG Status Sigils (`GameIcons.tsx`, `CombatScreen.tsx`):** Added `StatusSigilIcon` replacing raw OS emojis across Player & Enemy combat status bars, plus a sculpted brass `StarMedallionSvg` replacing bare `★ N` text for Regent Stars.
- **Open Bonfire Stages & Anvil Ritual (`BonfireScreen.tsx`, `styles.css`):** Eliminated the gray `.bonfire-stage-panel` box and `.inspect-card` Forge confirm dialog — Relics now use an open Reliquary Altar of carved stone plaques, Forge uses diegetic Anvil/Flame sigils + an open Anvil Forge Ritual confirmation stage with molten rune arrow, and Warp uses glowing Waystone medallions.
- **Illuminated Vellum Event Codex & Class Medallions (`styles.css`):** Restyled `.event-folio` as an aged-vellum illuminated codex page, sculpted `.combat-choice-confirm-btn` into a pointed forged-ember ribbon banner, and upgraded Class Select vessel buttons into circular forged-brass medallion tokens.

### Content v3.6.2 (Boss Intent Clearance, DEV-Only Map Hover Card & Altar of Embers Polish — OTA Only)
- **Large Boss Intent Clearance (`styles.css`):** Switched `.sprite-stage-wrap` from fixed `height: 132px` to `height: auto; min-height: 132px;` and elevated `.intent-badge` (`z-index: 8`, `margin-bottom: 4px`) so large bosses like Slime Boss never overlap their intent icon/damage.
- **DEV-Only Map Hover Popover (`WorldMapScreen.tsx`):** Gated `.map-node-popover` on `isDev` so enemy lineups & loot previews appear on mouse hover in DEV mode and stay hidden in NORMAL mode.
- **Altar of Embers QA Fixes (`styles.css`):** Fixed breathing keyframe (`idle-breathe`), added `.ember-altar-standee-wrap.vessel-ascend` level-up glow transition, and added `overflow-y: auto` + compact plaque typography guards for short landscape viewports.

### Content v3.6.1 (Altar of Embers Level Up Overhaul — OTA Only)
- **Carved Stone Rune Plaques (`BonfireScreen.tsx`, `styles.css`):** Replaced the boxy 2-column Level Up form table and right-aligned `.btn-sm` buttons with an open full-stage **Altar of Embers** — the Hero Vessel stands on a glowing runic Soul Circle beside a 4×2 grid of clickable Carved Stone-and-Brass Attribute Rune Plaques with large glowing sigil sockets, carved rank numerals, next-rank blessing previews, and pulsing soul-cost seals.

### Content v3.6.0 (Hand-Painted Arcane Orb Sprites: Lightning, Frost, Dark & Plasma — OTA Only)
- **Painted Orb Sprites (`src/public/art/orb_*.webp`, `CombatScreen.tsx`, `styles.css`):** Replaced inline SVG circle orbs with 4 bespoke hand-painted dark-fantasy `128×128` transparent `.webp` sprites (`orb_lightning.webp`, `orb_frost.webp`, `orb_dark.webp`, `orb_plasma.webp`).

### Content v3.5.3 (Clickable Status Bars, Seam Removal & CSS Specificity Fixes — OTA Only)
- **Clickable Player & Enemy Status Bars (`styles.css`):** Set `pointer-events: none` on `.combat-bottom` / `.hand-row` (and `pointer-events: auto` on `.corner-stack` and `.game-card`) so transparent padding above the hand never blocks clicking Player or Enemy status icons; added crisp hover highlight on `.status-btn`.
- **Removed Remaining Arena Seam & Cascade Polish (`styles.css`):** Removed `.combat-arena` `border-bottom` seam behind the hand, scoped `.game-card.illustrated-card.unplayable:not(.selected)` so selected Curses/Statuses keep their golden glow in Choice modals, and preserved `.shop-item-slot.is-sold` sold-card fade.

### Content v3.5.2 (Foreground-Opaque Unplayable Card State — OTA Only)
- **Illustrated Card Disabled State (`styles.css`):** Added `.game-card.illustrated-card.unplayable` (higher specificity than base `.illustrated-card` `filter`) keeping unplayable/out-of-energy cards 100% opaque in the foreground (`opacity: 1`, `drop-shadow` preserved) while clearly dimming them (`brightness(0.58) saturate(0.45)`) and tinting their energy cost numeral crimson `#ff6b6b`.

### Content v3.5.1 (Dark Paper Mario Die-Cut Kraft-Cardboard Standee Unification — OTA Only)
- **Cardboard Standee Art Unification (`src/public/art/enemy_*.webp`):** Re-processed all 29 new enemy standees with global magenta removal (eliminating all interior trapped pockets) and a smooth circular-Euclidean die-cut kraft-cardboard rim (`#e0ceb0` paper margin + `#8a7254` cut edge) matching the original hero and hollow-soldier tabletop standees.

### Content v3.5.0 (100% Bespoke Enemy Standee Art — All 48/48 Enemies Unique! — OTA Only)
- **29 New Hand-Painted Enemy Standees (`src/public/art/enemy_*.webp`, `artMap.ts`):** Generated bespoke dark-fantasy Dark Paper Mario transparent `512×512` standee cutouts for every remaining StS 1+2 minion and elite (`Cultist`, `Jaw Worm`, `Red Louse`, `Acid Slime`, `Gremlin Nob`, `Lagavulin`, `Book of Stabbing`, `Giant Head`, `Byrd`, `Blue Slaver`, `Snecko`, `Snake Plant`, `Taskmaster`, `Nemesis`, `Orb Walker`, `Spire Shield & Spear`, `Ancient Sentry`, `Axebot`, `Spire Growth`, `Soul Nexus`, `Devoted Sculptor`, `Shrinker Beetle`, `Terror Eel`, `Living Fog`, `Phantasmal Gardener`, `Spiny Toad`, `Frog Knight`, `Skulking Colony`, `Decimillipede`).
- **Automated Uniqueness Guard (`engine.test.ts`):** Added 20th Vitest test proving all 48+ enemies in `CONTENT_REGISTRY` map to 100% unique bespoke `.webp` standees with zero shared fallbacks.

### Content v3.4.1 (v3.4.0 UI Polish Fixes — OTA Only)
- **Independent QA Fixes (`CombatScreen.tsx`, `styles.css`):** Removed erroneous player stance aura from enemy standees, targeted `.hand-row .game-card:not(.dragging):hover` for compact-viewport zoom, and added high-contrast `#e8fffd` text styling for `.hp-bone-stamp .hp-shield-num` over the Osty skull crest.

### Content v3.4.0 (Final Anti-Officeware UI Polish: Stance Auras, Osty Crest, Calligraphic VFX & Compact Hover Zoom — OTA Only)
- **Combat Diegetic Polish (`CombatScreen.tsx`, `GameIcons.tsx`, `CombatVfxOverlay.tsx`, `styles.css`):** Added full-body Watcher Stance auras (`stance-aura-wrath/calm/divinity/penance`), bespoke `OstySkullShieldIcon` for Necrobinder Osty HP, calligraphic tapered VFX paths for `pierce`/`venom`/`oath`, and compact-viewport hover zoom on hand cards.
- **Title & Class Select Polish (`TitleScreen.tsx`, `ClassSelectScreen.tsx`, `styles.css`):** Moved OTA update banner to bottom-left glowing ember-wax seal (`title-ota-corner`), enriched `title-crest-svg` with radial ember gradient, replaced Class Select spacer div & web-tab underline with centered filigree heading and glowing brass pedestal ring.

### Content v3.3.1 (Vellum Contrast, Clip-Path & Wax Stamp Centering Fixes — OTA Only)
- **Independent QA UI Polish Fixes (`WorldMapScreen.tsx`, `CombatScreen.tsx`, `styles.css`):** Merged duplicate `GameIcons` import; darkened enemy names, node glyph, bloodstain tags, and `+N more` counter on light vellum `.map-node-popover`; removed light pastel inline `kw.accent` overrides on `.keyword-callout-chip`; reset stale `clip-path: none` on vellum slips so borders/shadows render cleanly; restored `translate(-50%, -50%)` centering on `.sold-wax-stamp`.

### Content v3.3.0 (Anti-Officeware UI Overhaul Part 2: Grimoire Spreads, Vellum Slips & Hand-Inked HUD — OTA Only)
- **Top HUD (`TopHud.tsx`, `GameIcons.tsx`):** Replaced SaaS 3-line hamburger with an ornate brass Astrolabe/Gear crest; added `LanternEyeIcon` (DEV/FOG toggle) and `HourglassSpeedIcon` (1×/2× pace toggle).
- **Tabletop Grimoire Spread (`OverlayScreens.tsx`, `styles.css`):** Replaced double-boxed `DeckModal` / `PileModal` web dialogs with an open full-stage tabletop card spread topped by a parchment title ribbon and crimson wax close seal.
- **Cartographer Field-Journal & Vellum Slips (`WorldMapScreen.tsx`, `styles.css`):** Replaced OS emojis in the World Map bottom bar with crisp SVGs (`SwordIcon`, `CompassIcon`, `CrownIcon`, `FlameIcon`); restyled the map node popover and combat keyword callouts as aged-vellum parchment slips.
- **Shop, Reward, Death & Victory Polish (`OverlayScreens.tsx`, `styles.css`):** Replaced boxy `SOLD` stamps with circular scalloped crimson wax seals, swapped OS emojis in Reward/Death screens for custom SVGs (`BloodDropIcon`, `SoulFlameIcon`, `CrownIcon`), upgraded Victory stats to engraved brass medallions, restyled `.toast-banner` as a tapered parchment whisper ribbon, and added cross-browser `scrollbar-color`.

### Content v3.2.1 (v3.2.0 Edge-Case Fixes — OTA Only)
- **Independent QA Edge-Case Fixes (`combat.ts`, `glossary.ts`, `CombatScreen.tsx`):** Routed `lose_hp`, `Pain`, and `Regret` through `losePlayerHp` so `Buffer` prevents all HP-loss sources; triggered `Mental Fortress` when exiting Divinity at end of turn; added live Block preview for `Auto-Shields` (`block_if_no_block`); scaled `next_turn_block` (`Dodge and Roll`) with Dexterity/Endurance/Frail; recursed `getCardKeywords` into conditional `then`/`elseSteps`; resolved upgraded card target in lethal indicator.

### Content v3.2.0 (StS 1+2 Delayed Next-Turn Hooks, Conditional Triggers & Class Powers — OTA Only)
- **Delayed Next-Turn Effects (`types.ts`, `combat.ts`, `silent.ts`, `defect.ts`):** Added `nextTurnEnergy`, `nextTurnDraw`, and `nextTurnBlock` on `CombatState`, wiring authentic StS behavior for `Flying Knee`, `Outmaneuver`, `Predator`, `Dodge and Roll`, and `Charge Battery`.
- **Conditional Triggers (`combat.ts`, `ironclad.ts`, `defect.ts`, `watcher.ts`, `colorless.ts`):** Added `if_target_status` (`Dropkick`), `if_enemy_attacking` (`Spot Weakness`, `Go for the Eyes`, `Fear No Evil`), `if_last_card_type` (`Follow-Up`, `Crush Joints`, `Sash Whip`, `Sanctity`), `if_stance` (`Inner Peace`, `Halt`), `if_cards_played_lt` (`FTL`), `block_if_no_block` (`Auto-Shields`), and `damage_on_kill` (`Feed`, `Sunder`, `Hand of Greed`).
- **Class Powers & Polish (`combat.ts`, `cards.ts`, `glossary.ts`):** Implemented `Mental Fortress` (Block on Stance change), `Like Water` (Calm EOT Block), `Devotion` (+Mantra/turn), `Brilliance` (+damage = Mantra gained), `Self Repair` (heal on combat victory), `Buffer` (prevent next HP loss), `Anger+` upgraded copy, and `Blind+`/`Trip+` `all_enemies` target override.

### Content v3.1.1 (Opaque Unplayable Cards, Universal Cross-Class Orb Setup & Choice Guards — OTA Only)
- **Unplayable Card Layering Fix (`styles.css`):** Replaced `.game-card.unplayable` `opacity: 0.48` with opaque dimmed `filter: brightness(0.62) saturate(0.58)` and softened `.combat-tray-backdrop` seam so unplayable/out-of-energy cards never look translucent behind horizontal tray lines.
- **Universal Cross-Class Orb Setup (`combat.ts`):** Every character now starts combat with `1` Orb slot so cross-class Defect orb cards always work; Defect starts with `3` Orb slots and auto-channels 1 Lightning orb at the start of each turn.
- **Choice Modal Edge-Case Guards (`combat.ts`, `App.tsx`, `CombatScreen.tsx`):** Prevented dead `CombatChoice` modals from opening after a lethal blow ends combat, and blocked `endPlayerTurn`/`resolveSingleEnemyTurn`/`finishEnemyTurnPhase` and the End Turn button while a card choice is open.

### Content v3.1.0 (Interactive Card Selection Prompts: Discard, Exhaust, Scry, Fetch & Upgrade — OTA Only)
- **Headless `CombatChoice` Engine (`types.ts`, `combat.ts`, `game.ts`):** Added pause-and-resume interactive card selection prompts (`discard_from_hand`, `exhaust_from_hand`, `upgrade_in_hand`, `put_on_draw_from_hand`, `put_on_draw_from_discard`, `scry`, `fetch_from_draw`, `fetch_from_discard`) with `onCardDiscarded` tracking (`discardedThisTurn`), ensuring played cards cannot target themselves and remaining card effects resume seamlessly after confirmation.
- **Silent Discard Archetype (`silent.ts`):** Wired authentic StS Discard mechanics on `Survivor`, `Acrobatics`, `Dagger Throw`, `Prepared`, `All-Out Attack` (random discard), `Sneaky Strike` (+2 Energy if discarded this turn), and `Storm of Steel` (discard hand → 1 Shiv/Shiv+ per card).
- **Ironclad / Defect / Watcher Prompts (`ironclad.ts`, `defect.ts`, `watcher.ts`):** Wired `Armaments` (chosen hand upgrade), `True Grit+` & `Burning Pact` (chosen exhaust), `Headbutt` & `Warcry` (place on top of draw pile), `Hologram` (fetch from discard), `Seek` (fetch from draw), `All for One` (return all 0-cost cards from discard), and `Cut Through Fate` / `Just Lucky` (authentic Scry N).
- **Tabletop Grimoire Choice UI (`CombatScreen.tsx`, `styles.css`):** Added a Dark Paper Mario tabletop card-spread overlay with parchment ribbon header, crimson wax selection seals, and sculpted ember Confirm clasp.

### Content v3.0.1 (Combat Fidelity Edge-Case Fixes — OTA Only)
- **Independent QA Edge-Case Fixes (`combat.ts`, `engine.test.ts`):**
  - Applied `Doubt` Weak *after* end-of-turn Weak decrement so it persists into the player's next turn.
  - Prevented `channelOrb` from resetting `orbSlots` back to 3 after `Consume` reduces slots to 0.
  - Kept `combat.ostyHp` and `combat.playerStatuses.bone_armor` strictly synced across all Necrobinder cards.
  - Passed `isAttack = true` on all 12 specialized Attack `EffectStep`s so `Talk to the Hand` procs consistently.
  - Returned `Flurry of Blows` from discard when entering Divinity via Mantra ≥ 10.
  - Stopped dead enemies mid-multi-hit when slain by Thorns/Flame Barrier/Bronze Scales, and returned early if `Pain` kills the player.

### Content v3.0.0 (StS 1+2 Combat Mechanics Fidelity Overhaul — OTA Only)
- **Necrobinder Osty Companion & End-of-Enemy-Turn Doom (`combat.ts`, `necrobinder.ts`):** Added true `combat.ostyHp` companion pool (starts at 10 HP, grows via `Bodyguard`, intercepts enemy attacks after Block, and scales `Unleash` attack damage); moved Doom execution to end-of-enemy-turn with full `Corpse Explosion` chaining.
- **Regent `starCost` Mechanic (`types.ts`, `cards.ts`, `combat.ts`, `regent.ts`, `CardView.tsx`):** Added `starCost` support with golden `★` cost crest on cards (`Falling Star` now costs 2 Stars & 0 Energy).
- **Temporary Buffs & Drawbacks (`combat.ts`, `ironclad.ts`, `silent.ts`, `defect.ts`, `watcher.ts`, `colorless.ts`):** Implemented authentic StS expiration & drawbacks for `Flex` (`strength_down`), `Piercing Wail`/`Dark Shackles` (`gain_strength`), `Flame Barrier` (temporary thorns), `Rage` (Block on Attacks this turn), `Battle Trance` (`no_draw`), `Biased Cognition` (-1 Focus/turn), `Wraith Form` (-1 Dex/turn), `Blasphemy` (die next turn), `Fasting` (-1 Energy/turn), `Consume` (-1 Orb slot), `Conclude` (ends turn), `Equilibrium` (`retain_hand`), `Recursion` (preserves evoked orb type & Dark charge), `Electrodynamics` (Lightning AoE), and `Flurry of Blows` (returns on stance change).
- **Active Status & Curse Penalties (`combat.ts`, `colorless.ts`):** Implemented `Burn` (-2/4 HP end of turn), `Void` (-1 Energy on draw), `Regret` (-hand size HP end of turn), `Doubt` (+1 Weak end of turn), and `Pain` (-1 HP when playing another card).
- **P1 Engine Bug Fixes (`combat.ts`):** Fixed upgraded `innate` check (`After Image+`, `Chill+`), prevented played Powers from inflating `exhaustPile`, made `Thorns`/`Flame Barrier`/`Bronze Scales` proc on all enemy attacks, decremented `Plated Armor` on HP loss, restricted `Talk to the Hand` to unblocked Attack damage, and fixed `Finisher` self-counting.

### Content v2.9.0 (Strict Semantic Card Art Matching & 6 Bespoke Class Defend Artworks — OTA Only)
- **6 Bespoke Class Defend Artworks (`card_ic/si/df/wa/nb/rg_defend.webp`):** Generated unique class-themed Defend vignettes (Ironclad iron heater shield, Silent shadow-mist buckler, Defect hexagonal energy barrier, Watcher lotus ward, Necrobinder skeletal rib ward, Regent gilded kite shield).
- **Strict Semantic Card Art Resolver (`artMap.ts`):** Eliminated blind archetype hashing that put weapon/dagger art onto Defend/Block Skills (e.g., Silent's Defend). Cards now resolve by exact mapping, semantic mechanic/element keywords, and strictly type-separated pools.
- **Automated Semantic Mismatch Guard (`engine.test.ts`):** Added a Vitest test enforcing that no pure Defend/Block Skill ever gets weapon/dagger art, no pure Attack ever gets shield/prayer art, and all 6 starter Defends have unique bespoke art.

### Content v2.8.1 (Full-Width Turn Banner Keyframe Alignment Fix — OTA Only)
- **Fixed `.turn-banner` Keyframe Centering (`styles.css`):** Removed stale `translateX(-50%)` from `@keyframes turn-banner-pop` so the full-width Dark Souls mist-and-gold Turn Banner stays dead-center across the battlefield.

### Content v2.8.0 (P0 Officeware Overhaul: Vellum Lore-Slips, Orbiting Defect Orbs & Forged Battle HUD — OTA Only)
- **Aged Vellum Lore-Slip (`OverlayScreens.tsx`, `TopHud.tsx`, `glossary.ts`, `styles.css`):** Replaced the dark SaaS `InspectPopover` alert modal with a warm antique vellum lore-slip featuring an enlarged brass-framed Relic medallion, dark sepia ink, and crimson wax-seal close stamp.
- **Orbiting Defect Arcane Orb Halo (`CombatScreen.tsx`, `styles.css`):** Replaced plain CSS circle orbs and dashed empty slots with a curved orbiting arc of bespoke SVG crystal orbs (Lightning, Frost, Dark, Plasma) and engraved antique-brass astrolabe sockets.
- **Forged Iron HP Troughs, Sweeping Dark Souls Turn Banner & Rune-Chevron Targeting (`CombatScreen.tsx`, `styles.css`):** Replaced `999px` pill HP bars, boxy brown turn banners, boxed lethal alerts, and dashed PowerPoint targeting arrows with forged iron-and-brass troughs, a full-width mist-and-gold Turn Banner, borderless crimson execution skull seals, sculpted war-bell End Turn button, and an animated rune-chevron targeting chain.
- **Parchment Scroll Map Interact Ribbon & Compass-Rose Thumbstick (`styles.css`):** Upgraded the Map Interact FAB into a pointed parchment scroll with a circular crimson wax `[E]` seal and engraved N/S/E/W brass compass ticks on the virtual thumbstick.

### Content v2.7.0 (Y-Sorted 2.5D Occlusion, 1.0× Default Zoom, Art Audit & Image Recycling Repo — OTA Only)
- **True Y-Sorted 2.5D Depth Occlusion (`WorldMapScreen.tsx`):** Merged all cardboard architectural structures, POIs, enemies/bosses, and the Hero into a single Y-sorted depth pass so walking north/behind any structure naturally occludes the hero behind it.
- **`1.0×` Default Gaming Zoom (`WorldMapScreen.tsx`):** Set `GAMING_ZOOM = 1.0` (with 2.5D tilt active at `>= 0.82×`) as the default camera zoom.
- **Art Audit & Image Recycling Repo (`ART_AUDIT.md`, `img_repo/INDEX.md`):** Cataloged all 48 enemies (23 sharing fallbacks) and 357 cards (319 sharing pooled art) and established `soulslay/img_repo/` for archiving and recycling replaced artwork.

### Content v2.6.0 (Pure-Terrain 5K Base Map + Paper Cardboard Pieces & Bonfire Glow Fix — OTA Only)
- **Pure-Terrain 5K Tiled World Map (`atlas_tile_0_0.webp`..`atlas_tile_1_3.webp`, `worldCollisionData.ts`):** Redrew the entire 6-region continent as **100% pure natural terrain** (zero baked-in buildings, towers, castles, cathedrals, ruins, or aqueducts), super-resolved across 8 seamless `1280×1440` tiles (`5120×2880` 5K UHD), and re-carved the exact pixel-accurate coastline collision mask so every architectural landmark and POI is represented solely by unified high-res Paper Mario cardboard standee pieces.
- **Fixed Sliding Red Bonfire Glow Bug (`styles.css`):** Added `transform-box: fill-box;` to `.map-bonfire-flicker` so the ember aura pulses cleanly centered on the bonfire instead of scaling around SVG `(0, 0)`.

### Content v2.5.0 (Hand-Painted Billowing Spectral Boss Mist — OTA Only)
- **Unified Hand-Painted Billowing Boss Fog (`boss_fog_ring.webp`, `WorldMapScreen.tsx`, `mapGen.ts`, `styles.css`):** Replaced the flat radial-gradient discs, dashed geometric `<circle>` rings, and split white/red colors with a single iconic Dark Souls visual language — two slow counter-rotating layers of hand-painted pale spectral billowing mist surrounding all 19 Boss arenas.

### Content v2.4.1 (DEV Mode Live Debug Telemetry HUD — OTA Only)
- **DEV Mode Debug Overlay (`WorldMapScreen.tsx`, `styles.css`):** Added a non-blocking `DEV TELEMETRY` panel (top-left, hidden in `NORMAL` mode) showing live **Zoom factor**, **Camera mode/center**, **Hero `(x, y)` coordinates & facing**, **POI counts**, and **nearby interactable ID**.

### Content v2.4.0 (5K Tiled World Map, Exact Card Text Bounds & Pirates Outlaws Grounded Breathing — OTA Only)
- **5K Tiled World Atlas (`atlas_tile_0_0.webp`..`atlas_tile_1_3.webp`, `WorldMapScreen.tsx`):** Super-resolved the parchment continent into 8 seamless `1280×1440` tiles (`5120×2880` effective 5K UHD) so zoomed-in Gaming Mode stays razor-sharp on both desktop and mobile GPUs.
- **Exact Card Text Bounds (`styles.css`):** Measured every card frame's painted ribbon (`7.8%–15%`), metal plaque (`59.8%–65.6%`), and weathered parchment scroll (`68.5%–89.5%`, `16%–84%` width) so titles, types, and descriptions never spill outside their painted frames.
- **Grounded *Pirates Outlaws* Breathing & Zero Office Circles (`styles.css`, `WorldMapScreen.tsx`):** Replaced floating `translateY` bobs in both Battle and World Map with grounded bottom-anchored squash-and-stretch breathing (`transform-origin: bottom center`, `scaleY`/`scaleX`) and ankle-pivoted walking waddle; removed all geometric rings/circles under the hero and map locations.

### Content v2.3.1 (Illustrated Card Responsive Specificity Fix — OTA Only)
- **Fixed Responsive Card Sizing Specificity (`styles.css`):** Separated base `width`/`height` onto `.game-card.illustrated-card` so `@media (max-height: 620px)` and `@media (max-height: 500px)` cleanly scale illustrated cards on shorter viewports and landscape phones, and ensured drag-ready illustrated cards never reintroduce a rectangular CSS `box-shadow`.

### Content v2.3.0 (Hand-Painted Sculpted Game Card Frames & Energy Gem — OTA Only)
- **Authentic Illustrated Card Frames (`card_frame_attack/skill/power/curse.webp`, `card_energy_orb.webp`, `CardView.tsx`, `styles.css`):** Completely removed CSS box borders/backgrounds on cards and replaced them with 4 bespoke hand-painted sculpted dark-fantasy card frames (forged crimson-iron Attack shield, riveted steel-blue Skill arch, ornate antique-gold Power medallion, cracked obsidian-thorn Curse octagon) with cut-out art windows, painted weathered parchment scrolls, and a sculpted hammered-brass Energy Gem medallion.

### Content v2.2.0 (Hand-Painted Paper Mario Cardboard Map Standees — OTA Only)
- **10 Bespoke Hand-Painted Paper Cardboard Landmark Standees (`prop_*.webp`, `LandmarkStructure3D.tsx`):** Replaced all geometric SVG polygon structures with 10 hand-painted die-cut Paper Mario cardboard standees (Watchtower, Gilded Cathedral, Obsidian Citadel, Stone Aqueduct, Dark Souls Bonfire, Merchant Pavilion Tent, Runic Shrine Obelisk, Gilded Chest, Ruined Archway, and Abyssal Monolith) featuring crisp pale-parchment cutout borders and tabletop drop shadows across the 4K overworld map.

### Content v2.1.1 (Card Inline Number & Landscape-Phone Media Query Fixes — OTA Only)
- **Fixed Inline Boosted/Nerfed Card Text (`CardView.tsx`, `styles.css`):** Wrapped card description inside `<span className="card-desc-text">` with `display: grid; align-content: safe center;` so dynamically colored numbers stay inline and overflowing text scrolls cleanly from the top.
- **Fixed Landscape-Phone Card Breakpoint (`styles.css`):** Added `@media (max-height: 500px)` after `@media (max-height: 620px)` so compact landscape phones (`148px` card height) fit cleanly inside `.combat-bottom`.

### Content v2.1.0 (Apple Maps 3D Landmarks, Battle Ground-Y Rule & Dark Fantasy Tarot Cards — OTA Only)
- **Apple Maps–Style 2.5D Isometric 3D Structures (`LandmarkStructure3D.tsx`, `WorldMapScreen.tsx`):** Added 20 multi-faced 3D extruded architectural structures (watchtowers, twin aqueducts, obsidian citadel, gilded cathedral, ruin arches, monoliths) with sunlit/shaded faces & cast shadows across all 6 regions, plus 3D upright props for Bonfires, Peddler Tents, Shrines, and Treasure Chests in Gaming Mode.
- **Explicit Per-Background Ground-Y Rule & Centered Battle Framing (`artMap.ts`, `CombatScreen.tsx`, `docs/gen_ui.md`):** Measured and codified `groundYPercent` (`81%–84%`) per battle backdrop in `BIOME_STAGE_SPECS` so Hero & Enemies always plant their feet on the exact painted stone floor regardless of screen form factor, and moved the Hero inward from the left edge (`left: 23%`) to face enemies cleanly across the arena.
- **Game-Not-Office Dark Fantasy Tarot Cards (`styles.css`):** Upgraded cards to proud `146×206px` double-bevelled cardstock with sculpted ember-wax Energy medallions, recessed warm aged-parchment scroll description boxes (`color: #26180c` ink, emerald/crimson boosted/nerfed numbers), and **zero text truncation**.

### Content v2.0.1 (Hero Facing Flip Fix — OTA Only)
- **Fixed Hero Left/Right Facing on Overworld (`WorldMapScreen.tsx`):** Separated the SVG horizontal flip `transform="scale(-1, 1)"` onto an outer `<g>` so the inner CSS walking-bob `transform: translateY(...)` animation no longer overrides left-facing orientation.

### Content v2.0.0 (2.5D Free-Roam Tabletop Overworld, 4K Atlas, Collision Mask & Boss Fog Walls — OTA Only)
- **4K High-Res World Atlas + Baked Walkability Collision Mask (`world_atlas_4k.webp`, `worldCollisionData.ts`):** Upgraded the illustrated parchment continent to seamless `3840×2160` 4K resolution and carved a `230×140` coastline collision mask directly from the artwork (blocking oceans/bays/straits with smooth wall-sliding movement and a hand-inked Grand Stone Sea-Bridge to Glory Island).
- **Dense ~200-POI Free-Roam World (`mapGen.ts`):** Expanded from 81 landmarks to ~200 dense overworld encounters, roaming elites, shrines, caches, 18 Bonfires, 6 Secret Vaults, and all 19 StS 1+2 Bosses — every POI verified on walkable terrain.
- **Free-Roam Controls (`WorldMapScreen.tsx`):** Added 60 FPS **WASD / Arrow keys** movement on desktop + antique brass **Virtual Thumbstick Controller** for mobile/touch (also toggleable on web).
- **2.5D Tabletop Diorama & White/Red Boss Fog Walls:** Tilted 2.5D perspective plane in zoomed-in **Gaming Mode** with upright cardboard standees (`hero_*.webp`, `boss_*.webp`, enemies) & ground shadows, swirling **White & Crimson Dark Souls Boss Fog Walls** warning of boss arenas, and smooth flattening to top-down **Overview Mode**.
- **Proximity Rules & Bonfire Teleport (`game.ts`):** Hostile battles auto-trigger on proximity (`< x` distance); Shops/Events/Bonfires/Treasures are discovered on proximity and triggered by clicking or pressing the contextual **Interact `[E]`** button; defeated respawning minions turn **grey**, while defeated Elites & Bosses are **removed**; **Bonfire Teleport** is available right from the start.
- **Camera Modes & Smooth Lantern Fog of War:** `DEV` mode reveals the full world with free mouse-wheel zoom & pan; `NORMAL` mode shrouds unexplored land in smooth circular lantern Fog of War and locks camera to 2 clean modes: **Gaming Mode** (fully zoomed in) and **Overview Mode** (fully zoomed out, `[M]`).

### Content v1.4.0 (Hand-Crafted Landmark Map, DEV/NORMAL Fog-of-War Modes & Safe-Path Auto-Travel — OTA Only)
- **Hand-Crafted Image-Aligned World Map (`mapGen.ts`):** Placed 81 iconic locations pixel-accurately onto the real painted landmarks of `world_atlas_parchment.webp` (towers, ruined courtyards, forest lakes, twin aqueducts, mountain peaks, obsidian citadel, gilded cathedral) connected by sparse, sensible geography-respecting trails — with all 19 StS 1+2 Bosses, 18 Bonfires, shortcuts, and hidden vaults.
- **Two Modes (`DEV` / `NORMAL` Fog of War):** Added `gameMode: 'dev' | 'normal'` (defaulting to `'dev'` for now, toggleable in Top HUD). `DEV` reveals the entire world map; `NORMAL` hides unexplored regions under Fog of War until discovered by exploration.
- **Direct Single-Click Auto-Trigger & Safe-Path Multi-Hop Travel:** Clicking any adjacent node moves there and immediately auto-triggers Battle, Shop, Event, Bonfire, or Treasure. Clicking any non-adjacent node automatically walks along the shortest safe cleared path (`findSafePathToNode`) and auto-triggers the destination — refusing to bypass active undefeated enemies.

### Content v1.3.0 (True Non-Grid Organic Continental World Map & Hand-Illustrated Parchment Atlas — OTA Only)
- **Zero-Grid Organic Continental Generator (`mapGen.ts`):** Completely replaced the old 10×6 rectangular grid with sweeping cubic-Bezier pilgrimage roads, looping Dark Souls side-wings, outward scenic spurs, hidden dead-end secret alcoves, and 55-pass 2D force-directed + Laplacian curve relaxation (~199 nodes across 6 spiral-ring regions, avg degree ~2.11, 0 softlocks).
- **Hand-Illustrated Antique Fantasy Continent (`world_atlas_parchment.webp`):** Replaced tiled region boxes with a single 1920×1080 hand-inked parchment continent illustration (coastal waves, SW ruined hills, NW mossy forests, N sunken aqueduct city, NE craggy violet highlands, SE crimson volcanic citadel, and Center-South gilded cathedral island) aligned directly beneath the interactive trails.

### Content v1.2.1 (Perfected Strike, Echo/Deva Form+ Ethereal & Double Tap/Burst Expiry Fixes — OTA Only)
- Fixed `ic_perfected_strike` to count itself during execution (matching its live preview), wired `ethereal: false` upgrade overrides so `Echo Form+` and `Deva Form+` are no longer Ethereal, expired unused `Double Tap` and `Burst` stacks at end of turn, unified `CombatScreen.handleCardClick` on `isCardPlayableInCombat`, and aligned `events.ts` HP-loss text to `-20% Max HP`.

### Content v1.2.0 (Phases 2–4 Complete: 19 Bespoke Boss Standees, True StS 1+2 Card & Boss Mechanics, 20 Shrine Events & Class Card Vignettes — OTA Only)
- **19/19 Bespoke StS 1+2 Boss Standees:** Generated custom Dark Paper Cardboard paper-cutout standees for every boss in the world: *The Guardian*, *Hexaghost*, *Slime Boss*, *Vantom*, *Ceremonial Beast*, *The Kin*, *Bronze Automaton*, *The Champ*, *The Collector*, *The Insatiable*, *Knowledge Demon*, *Kaiser Crab*, *Awakened One*, *Time Eater*, *Donu & Deca*, *The Queen*, *Test Subject*, *Doormaker*, and *Corrupt Heart*.
- **True StS 1+2 Combat & Boss Mechanics:** Implemented real **X-Cost** (`Whirlwind`, `Skewer`, `Tempest`, `Malaise`, `Reinforced Body`), **Hand/Combat Upgrades** (`Armaments`, `Apotheosis`), **Strength Multipliers** (`Heavy Blade` 3×/5×), **Dynamic Counters** (`Perfected Strike`, `Blizzard`, `Thunder Strike`), **On-Death Detonation** (`Corpse Explosion`), **Double-Play & Powers** (`Double Tap`, `Burst`, `Echo Form`, `Rushdown`, `Talk to the Hand`, `Deva Form`), **Conditional Playability** (`Clash`, `Grand Finale`), and **Signature Boss Passives** (*Awakened One* Curiosity, *Time Eater* 12-card Time Warp, *Corrupt Heart* Beat of Death + 200 Invincible cap, *Guardian* Thorns, *Automaton*/*Donu & Deca* Artifact).
- **20 Shrine Events, Unique Area Locations & Class Card Art:** Expanded `events.ts` from 3 to 20 StS 1+2 / Dark Souls events, diversified all ~300 node names across the 6 areas, and generated 8 bespoke Dark Paper Cardboard class card vignettes for Defect, Watcher, Necrobinder, and Regent.

### Content v1.1.1 (Bone Armor Stamp Position Fix — OTA Only)
- Positioned Necrobinder's Osty `.hp-bone-stamp` on the right end of the Hero HP bar (`left: auto; right: -11px`) so it never overlaps the steel-blue Block stamp on the left.

### Content v1.1.0 (Phase 1 Visual Overhaul: 6 Bespoke Hero Standees, 6 Grounded Biome Dioramas, 32 Custom Relic Icons & Illustrated Parchment Atlas — OTA Only)
- **6/6 Bespoke Dark Paper Cardboard Hero Standees:** Generated custom paper-cutout standees for *The Defect*, *The Watcher*, *The Necrobinder* (with Osty), and *The Regent* to join *The Ironclad* and *The Silent* — zero reused hero sprites across all 6 StS 1+2 classes.
- **6/6 Grounded Biome Battle Dioramas (Zero Floating Characters):** Generated 4 new 16:9 Dark Paper Cardboard battle arenas (*Overgrown Undercroft*, *The Hive & Gloam*, *The Beyond Citadel*, *Glory & Abyssal Heart*) specifically composed with wide perspective stone ground floors, and anchored `.combat-stage-backdrop` & standee feet directly onto the painted stone floor with crisp contact shadows.
- **32/32 Bespoke Relic SVG Icons (`RelicArtIcon`):** Crafted unique Dark Paper Cardboard SVG icons for all 22 new StS 1+2 relics (including all 6 class starter relics) — zero fallback rings.
- **Illustrated Antique Parchment World Atlas:** Etched all 6 biome diorama illustrations directly into the parchment Atlas (`parchmentEtch` + `multiply`) and replaced the heavy dark bottom bar with minimal diegetic ink cartographer controls.

### Content v1.0.3 (Card Highlight Cascade, Finisher Preview Accuracy & Compact Ground Breakpoint Fix — OTA Only)
- Fixed `.game-card.selected` / `.game-card.dragging` gold border cascade over `.arch-*` class palettes, aligned `.combat-stage-backdrop` / `.combat-tray-backdrop` compact media query to `max-height: 500px` in lockstep with `.combat-bottom`, fixed *Finisher* (`damage_per_attack_played`) live hit count preview (`attacksPlayedThisTurn + 1`), and applied `.hp-bar-armored` when Osty Bone Armor is active.

### Content v1.0.2 (Grounded Paper-Cardboard Battle Floor, Class Card Palettes, Dynamic Card Previews & Watercolor Atlas — OTA Only)
- **Grounded Battle Stage (Zero Floating Characters):** Anchored the diorama backdrop above the dark tabletop hand-tray so the stone floor is never hidden behind hand cards, added a biome-tinted perspective stone terrace floor + corrugated cardboard stage lip directly under Hero and Enemy feet, and strengthened contact shadows. Codified this in [docs/gen_ui.md](docs/gen_ui.md).
- **6 Class-Specific Card Frame Palettes:** Gave Ironclad (Crimson Iron), Silent (Emerald Venom), Defect (Sapphire Cobalt), Watcher (Royal Amethyst), Necrobinder (Spectral Jade), and Regent (Solar Gold) distinct tabletop card frames.
- **Dynamic Live Damage Previews & Class-Weighted Shops:** Extended `computeLiveCardMetrics` to preview live damage & `☠ LETHAL` badges for *Body Slam*, *Claw*, *Sovereign Blade*, *Barrage*, *Finisher*, *Astral Pulse/Supernova*, and *Soul Storm*; weighted 2 of 4 Shop card slots toward the active class; added Osty Bone Armor shield stamp to Hero HP bar; replaced dashed Atlas area boxes with soft antique watercolor biome washes.

### Content v1.0.1 (Map Softlock Fix, Defect Orb Cleanup, Shiv Accuracy Preview & 6-Class Compact Layout — OTA Only)
- **Zero-Softlock Giant Map Guarantee (`mapGen.ts`):** Excluded `boss_corrupt_heart` and secret illusory alcoves from Prim's spanning tree so every Area Gate Boss and the Corrupt Heart are 100% reachable across all seeds without ever routing through a locked gate, and moved the Undercroft ↔ Beyond Citadel elevator to an unlockable Area V Boss shortcut.
- **Combat & UI Fixes:** Removed duplicate Defect Orb row accidentally rendered over enemies in `CombatScreen.tsx`, wired `Accuracy` (`step.isShiv`) into live Shiv card damage previews, tightened the 6-class switcher for `854×480`, and aligned `Demesne` & `Catalyst+` card descriptions with their exact effects.

### Content v1.0.0 (The Full Game: All 6 StS 1+2 Classes, 200+ Cards, All 19 Bosses & Giant ~300-Node Procedural World Atlas — OTA Only)
- **Full Slay the Spire 1 + 2 Playable Roster (6 Classes):** *The Ironclad*, *The Silent*, *The Defect* (full Lightning/Frost/Dark/Plasma Orb slots + Focus), *The Watcher* (Calm/Wrath/Divinity + Mantra + Mark), *The Necrobinder* (StS 2: Osty Bone Armor + Doom + Souls), and *The Regent* (StS 2: persistent Cosmic Stars + Sovereign Blade Forge).
- **200+ Playable StS 1+2 Cards & 32 Lv.1→Lv.5 Relics:** Full modular card sets under `src/data/cards/` (`ironclad.ts`, `silent.ts`, `defect.ts`, `watcher.ts`, `necrobinder.ts`, `regent.ts`, `colorless.ts`) backed by pure engine primitives, plus all 6 class starter relics and 26 classic StS 1+2 / Dark Souls relics.
- **Giant Procedural 6-Area Continental World Atlas (~300 Nodes, ~26×–30× Prototype):** Seeded sparse Dark Souls graph generator across *I. Exordium Outskirts*, *II. Overgrown Undercroft*, *III. The Sunken City*, *IV. The Hive & Gloam*, *V. The Beyond Citadel*, and *VI. Glory & Abyssal Heart*, featuring 18 Bonfires, hidden Secret Illusory Vaults, unlockable one-way shortcuts, interactive pan/zoom parchment atlas + chapter ribbon, and **all 19 StS 1+2 Bosses** culminating in the **Corrupt Heart**.

### Content v0.9.3 (Energy Medallion Shake Cascade Fix — OTA Only)
- Fixed CSS cascade/specificity so `.energy-medallion.energy-shake` and `.energy-medallion.depleted.energy-shake` win over `.energy-medallion` / `.depleted` and display the crimson drop-shadow flash reliably.

### Content v0.9.2 (Energy Medallion Shake Silhouette & Altar Polish — OTA Only)
- Fixed `.energy-shake` on `EnergyOrbSvg` to use `filter: drop-shadow(...)` instead of square `box-shadow`, and removed remaining OS emojis from the Bonfire Soul-Vessel Altar readouts.

### Content v0.9.1 (Anti-Office-UI Overhaul: SVG Energy Medallion, Soul-Vessel Altar, Soul-Gem Pips & Antique Grimoire Typography — OTA Only)
- **Bespoke SVG Burning Ember Energy Medallion (`EnergyOrbSvg`):** Replaced the flat CSS circle Energy Orb with an iron-and-brass compass medallion with rotating filigree ring and glowing ember core.
- **Soul-Vessel Level-Up Altar & Soul-Gem Relic Pips:** Replaced the Bonfire Level-Up table with a live pulsing Hero standee + per-attribute SVG sigils and segmented brass pips; replaced flat HTML Relic progress bars with glowing Soul-Gem diamond pips and golden `EQUIPPED` wax seals.
- **Zero Office/Web Chrome Remaining:** Switched `--font-ui` from `Inter`/`system-ui` to antique book-serif (`Crimson Pro` / `Palatino` / `Georgia`), replaced OS emojis (`♥`, `✦`, `🩸`, `💨`, `📌`) with custom SVG game icons & tabletop runes (`EXH`/`RET`), replaced the Shop's CSS `border: 2px dashed` wireframe with a double-trimmed crimson-gold tapestry rug, chamfered keyword callouts & pointed release banners, and styled custom dark-brass scrollbars. Codified the Anti-Office-UI rules in [docs/gen_ui.md](docs/gen_ui.md).

### Content v0.9.0 (Zero Rectangular Web Buttons — Pointed StS Banners, Unwrapped Statuses & Engraved Ledgers — OTA Only)
- **Pointed StS-Style Game Banners:** Replaced all plain HTML rectangular `.btn` buttons (`End Turn`, `Embark`, `Engage Battle`, `Proceed`, Forge actions, Event choices) with hand-cut pointed/chamfered dark-fantasy brass & iron banners (`clip-path: polygon(...)`).
- **Borderless Engraved Navigation & Secondary Links:** Replaced rectangular `← Map`, `✕`, `Equip`/`Unequip`, and `Dismantle` buttons with clean borderless engraved `.game-link-btn` glyphs.
- **Unwrapped Game Elements Across Every Screen:** Removed pill boxes from Combat `.status-tag` badges, removed rectangular boxes from Class Select vessel switchers, Bonfire Level-Up attributes (now an engraved ledger), Bonfire Relics, Shop Relics, and Reward Relic drops; notched all parchment popovers, Event folios, and Deck modals.

### Content v0.8.5 (Compact Title Screen Standee Framing — OTA Only)
- Scaled and positioned Title Screen standees cleanly at compact landscape (`854×480`) so *Ashen Knight*, *Hollow Thief*, and *Ashen Warden* frame `SOULSLAY`, `Continue Journey` / `New Journey`, and the corner version whisper with zero overlap.

### Content v0.8.4 (Illustrated Biome Parchment Map, Living Paper Theater Title Screen & Zero Hover Scrollbar — OTA Only)
- **Faded Antique Biome Illustrations on World Map:** Rendered sepia-etched `bg_outskirts.webp` and `bg_crypt.webp` diorama artwork directly into each side of the winding river divider on the parchment map (`multiply` blend mode + clip paths) so each region feels richly illustrated while keeping trails and nodes razor-sharp.
- **Game-Like Living Paper Theater Title Screen:** Framed `SOULSLAY` with the *Ashen Knight*, *Hollow Thief*, and towering *Ashen Warden* paper standees, an ornate inked sword divider rule, and a StS-style borderless vertical game menu with glowing sword pointers.
- **Zero Hover Scrollbar:** Changed `.hud-relics` from `overflow-x: auto` to `overflow: visible` so hovering Relic icons never spawns a scrollbar in the Top HUD.

### Content v0.8.3 (Seamless Overlaid Top HUD & Compact Viewport Polish — OTA Only)
- Made `.top-hud` `position: fixed` over the full-bleed stage so the World Map parchment, Bonfire cathedral, and Combat diorama extend seamlessly to `y = 0` with zero horizontal seam.
- Tuned compact landscape (`854×480`) card height/padding so even a 6-card fanned hand stays cleanly clear of the bottom viewport edge, and restored crisp descriptions on Class Select starter preview cards.

### Content v0.8.2 (Unwrapped Graphical Relics/Piles/Emblems, Zero Toasts & Brass Plaques — OTA Only)
- **Bespoke Unwrapped Relic Illustrations (`RelicArtIcon`):** Crafted unique multi-color Dark Paper Cardboard SVG icons for all 10 Relics and removed CSS circle borders around Relics in Top HUD, Reward, Shop, Bonfire, and Class Select.
- **Unwrapped Graphical Deck Stacks & Bonfire Emblems:** Replaced CSS-circle Draw/Discard/Exhaust buttons with layered fanned `<CardStackIcon />` graphics and replaced CSS-circle Bonfire Rest Site orbs with large (`44px`) unwrapped glowing emblems floating over the flames.
- **Removed Remaining Web-App Chrome:** Eliminated `.toast-banner` snackbar pills, replaced the giant full-screen empty black `.bonfire-drawer` with naturally sized floating panels, faded `TopHud` seamlessly into the scene with custom SVG controls, scaled up Combat Enemy Intent icons (`25px`), added SVG paper-grain texture + drop chips to the World Map, upgraded buttons to beveled dark-fantasy brass plaques, and lifted the Combat hand cleanly off the bottom edge.

### Content v0.8.1 (HP Bar Flex Width & Toast Polish — OTA Only)
- Fixed `.hp-bar-track` flex width (`flex: 1; width: 100%`) inside `.hp-bar-wrap` so Hero/Enemy HP bars, `HP/MaxHP` labels, steel-blue `.hp-bar-armored` rims, and pulsing `.hp-bar-danger-slice` previews render at full width across all viewports.
- Anchored `.toast-banner` cleanly at bottom-center (`bottom: 10px`) so it never overlaps Bonfire sub-view headers at `854×480`.

### Content v0.8.0 (Principle-Driven Full-Game Visual Overhaul — OTA Only)
- **Codified Core UI Design Principles in [docs/gen_ui.md](docs/gen_ui.md):** (1) *This is a GAME, not a presentation* — prefer vivid, lively, graphical ways to show info; (2) *Do not add a UI component unless it's for a good reason*.
- **Custom Hand-Inked SVG Game Icons (`GameIcons.tsx`):** Replaced generic OS emojis across World Map nodes, Enemy Intents, HP/Block shields, and Bonfire medallions with unified Dark Paper Cardboard SVG silhouettes.
- **Uncluttered Living Parchment World Map:** Removed the permanent bottom travel strip and top text legend; lit Bonfires flicker warmly, reachable inked trails animate with marching pulses, and tapping a node opens a smartly anchored contextual callout right beside it.
- **Zero-Bar Combat & StS Graphical HP/Block Bar:** Removed the top combat text log strip; stamped a graphical Shield emblem directly onto armored HP bars and rendered unblocked incoming damage as a pulsing hazard slice inside the Hero's HP bar.
- **StS Rest Site Bonfire, Signature-Card Class Select & In-World Overlays:** Replaced Bonfire's web tab bar with circular StS Rest Site medallions over the glowing fire; replaced Class Select's 8-stat spreadsheet with 3 fanned signature starter cards; stripped marketing copy from Title Screen; staged Shop (Merchant's Rug + `SOLD` wax stamps), Reward (dimmed battlefield Spoils), Event (Shrine Folio), Death (`YOU DIED` crimson mist band), Victory (`LORD OF ASH SLAIN` gold mist band), and unified warm cardstock modals.

### Content v0.7.2 (Diegetic Map Hero Pawn & Actionable-Only Travel Strip — OTA Only)
- Replaced dead disabled `"You Are Here"` / `"Adjacent Only"` buttons on the World Map with a diegetic **miniature Hero paper standee pawn** standing directly on the player's current node, and hid the travel button whenever no action is available.
- Strengthened Design Principle #1 in [docs/gen_ui.md](docs/gen_ui.md) to explicitly forbid office-presentation / web-form placeholder controls.

### Content v0.7.1 (Parchment Map Framing, Toast Anchor & Zero-Jump Combat Lock — OTA Only)
- Fixed World Map SVG framing (`viewBox="-48 0 1156 545"` + `preserveAspectRatio="xMidYMid meet"` over full-bleed CSS parchment) so outermost nodes, labels, and `Weeping Statue` never clip or collide with the bottom floating travel strip at `854×480` or `1280×720`.
- Moved map legend/stats to the top parchment margin and anchored `.toast-banner` top-center below the Top HUD so toasts never obscure the travel strip's `Drops:` preview.
- Locked `.combat-float-header` (`24px`) and `.combat-bottom` (`192px` / `164px`) to exact heights for true `0px` `.combat-arena` jump on End Turn, and tightened Bonfire Rest padding on compact landscape screens so the fire shines cleanly.

### Content v0.7.0 (StS Game-Stage Overhaul: Zero Boxy UI & Full-Bleed Parchment Map — OTA Only)
- **Full-Bleed StS Aged Parchment World Map:** Removed the permanent `250px` right sidebar box and dashed biome boxes; the entire map is now a weathered warm parchment scroll with hand-inked topography doodles, compass rose, borderless inked node icons, hand-drawn current-node ink rings, curved dotted trails, and a compact floating bottom-center travel strip.
- **Borderless StS Combat Stage & Top HUD:** Removed rectangular `.unit-plate` boxes around Hero & Enemies (standees now stand directly on the diorama floor with sleek floating HP bars and borderless floating intents above their heads), replaced boxy pile pills with circular StS corner deck/discard/exhaust medallions, and streamlined the Top HUD into a sleek borderless ribbon with circular Relic medallions.
- **De-Boxed Bonfire & Class Select:** Replaced SaaS cards on Class Select with a full-bleed StS-style hero standee diorama stage + bottom vessel switcher; opened up the Bonfire Rest tab so the glowing Bonfire diorama breathes cleanly above a compact floating rest/warp bar.

### Content v0.6.2 (Target-Specific Card Damage Preview Fix — OTA Only)
- Fixed hand card attack previews so cards use **only player info** (`Strength`, `Weak`, `Wrath`, `Arcana`) by default and dynamically apply enemy-specific modifiers (like `Vulnerable` ×1.5 and `☠ LETHAL`) **only** when that card is actively pointed at that specific enemy (dragging arrow onto the enemy or hovering the enemy with the card selected).

### Content v0.6.1 (Keyword Callout Positioning Fix — OTA Only)
- Positioned combat keyword callouts cleanly in the upper-left arena sky (`top: 36px; left: 14px`) so they never overlap the Hero's HP bar or status badges.

### Content v0.6.0 (StS Card Frames, Icon-First Combat UX, StS Parchment Map & Confirmations — OTA Only)
- **Concise Design Principles:** Added a crisp 6-point Design Principles section at the top of [docs/gen_ui.md](docs/gen_ui.md).
- **StS-Style Distinct Card Frames:** Added distinct art-window silhouettes per card type (angular beveled `Attack`, arched `Skill`, circular gold medallion `Power`, jagged `Curse`), centered metallic type plaques, and **color-coded live numbers** (green = boosted, red = weakened).
- **Icon-First Combat Clarity:** Replaced verbose text on Enemy Intents & Status badges with crisp icon + number badges (full details + fixed `Drops:` on tap); added Total Incoming Damage pill, `☠ LETHAL` enemy badge, dynamic Keyword Callout stack on card focus, smart `End Turn` glow, and unaffordable-card Energy Orb shake.
- **StS Parchment Map & Bonfire Confirmations:** Aged parchment scroll backdrop, curved inked trails, pulsing reachable nodes, double-tap-to-travel, locked `🔒` shortcut preview, node enemy/drop preview, Card Forge side-by-side **Before → After** confirmation modal, Level-Up Before → After stat previews, Relic merge progress bars, and Reward unclaimed-loot confirmation.

### Content v0.5.2 (Event Showcase Hover Fix — OTA Only)
- Scoped card hover lift to `.game-card.playable:not(:disabled):hover` and added top clearance in `EventScreen` so display-only showcased cards never lift over the outcome text.

### Content v0.5.1 (Event Outcome Showcase & Double-Tap Guard — OTA Only)
- Overhauled `EventScreen` to display a full visual **Outcome Showcase** after choosing an option: renders the actual gained Relic card (icon, level, effect, auto-equipped/merged status), the actual gained or upgraded `<CardView />`, and stat-delta pills (`+Souls`, `HP`, `+Attribute`).
- Added a `320 ms` accidental double-tap guard on `"Return to Map"` so fast taps never accidentally skip the event outcome.
- Added `"✓ Added <Card> to your deck!"` confirmation badge on `RewardScreen`.

### Content v0.5.0 (Unique Paper Art for All 30 Cards, Per-Enemy Drop Tables & Rich Attack/Shield VFX — OTA Only)
- **30/30 Unique Dark Paper Cardboard Card Illustrations:** Generated 22 brand-new paper-cutout card artworks so every single card in the game has its own unique art (enforced by unit test).
- **Fixed Per-Enemy Card Drop Tables:** Every enemy now has a fixed thematic `dropCardIds` table (e.g., *Hollow Soldier* drops Vanguard weapons/shields, *Plague Acolyte* drops Venom/Poison cards, *Crypt Skeleton* drops Doom/Exhaust cards), visible when inspecting enemies in combat so players can farm specific enemies at Bonfires.
- **Rich Per-Action Combat Animations:** Added 7 distinct card VFX overlays (`slash`, `cleave`, `pierce`, `fire`, `venom`, `doom` bell, `oath` beam), an unmistakable hand-inked **Shield Emblem SVG** (`ShieldEmblemSvg`) on Block gain/blocks, a **cracked splitting Shield SVG** on block break, and an incoming crimson slash on enemy hits.
- Delivered as a fast **OTA-only content update** (`./build.sh --ota`) — compatible with Shell APK `v1.1` with zero APK reinstall required!

### Shell v1.1 / Content v0.4.0 (Critic Audit Overhaul: OTA, Touch UX, Paper Chrome & Animations)
- **GitHub OTA & Shell Hardening (`v1.1`, `versionCode 11`):** Exempted `soulslay/ota/**/*.zip` from Git LFS so `raw.githubusercontent.com` serves real zip bytes; moved OTA `ServerPath` setup into `MainActivity.load()` before `super.load()` (zero double-load); added `SoulslayOtaPlugin.applyUpdate()` so background OTAs never force-reload mid-combat; enforced `android:allowBackup="false"`, 20s read timeout, and stale cache cleanup.
- **Card Controls & Layout Fixes:** Fixed tap-on-center/bottom of cards being swallowed as a drag; locked `.hand-row` `min-height` so the combat arena never jumps on End Turn; eliminated cost-orb clipping on hover; fixed `ATTACKUNCOMMON` footer collision at `854×480`.
- **Touch-Friendly Inspection & Piles:** Tapping any Top HUD Relic, Bloodstain, Status tag, Stance, or Enemy Intent now opens a crisp parchment Inspect Popover; `Draw`, `Disc`, and `Exh` pills open Pile Viewer modals.
- **Full `gen_ui.md` Presentation Parity & Dark Paper Cardboard Chrome:** Added delayed HP trailing damage bars, `400 ms` lethal-hit pause on player turn, staggered card draw pop-in, `"TURN X"` banner, Relic proc flash + chime, status tint flashes + `poison`/`hit`/`block_break` SFX, block-break shatter ring, gold-foil shimmer on `+` cards, matte cardstock/parchment UI chrome, custom SVG Title crest, and shifted World Map labels cleanly below the current-node ring.

### Shell v1.0 / Content v0.3.0 (Dark Paper Cardboard Art, Presentation Choreography & GitHub OTA)
- **Split Shell APK + GitHub OTA:** Separated `VERSION` (`1.0`, Shell APK `release/soulslay_shell_v1.0.apk`) and `CONTENT_VERSION` (`0.3.0`, OTA bundle `ota/v1/soulslay_ota.zip` + SHA-256 `manifest.json`). Added `OtaUpdater.java` + `MainActivity.java` offline-first auto-updater.
- **Dark Paper Cardboard Art Style:** Replaced all 21 game artworks (3 diorama backgrounds, 2 heroes, 8 monsters/bosses, 8 card vignettes) with a unified **"Dark Paper Mario"** simplified cardstock/cardboard cutout style with crisp parchment rim edges and 2.5D paper-crumple/tilt animations.
- **Presentation & Animation Choreography:** Expanded [docs/gen_ui.md](docs/gen_ui.md) with full animation chaining & intuitive UI design; added two-stage Enemy Turn telegraph spotlight + sequential resolution and a `1× / 2×` animation speed toggle in the Top HUD.

### v0.2.4 (UI Layering Spec & Sequential Paced Enemy Turns)
- Added [docs/gen_ui.md](docs/gen_ui.md) documenting the canonical z-index layering stack (cards strictly on top of enemies/arena) and action-pacing delay rules.
- Split Enemy Turn execution into pure step functions (`beginEnemyTurnPhase`, `resolveSingleEnemyTurn`, `finishEnemyTurnPhase`) so enemies now attack **one-by-one** with a readable `560 ms` beat, acting-enemy highlight, and input lock during Enemy Turn.
- Enforced strict z-index layering in `styles.css` so lifted hand cards always draw on top of enemies.

### v0.2.3 (Drag Pill & Floating VFX Positioning)
- Fixed CSS cascade specificity on `.floating-drag-card .game-card` so `"Release to Play"` sits cleanly above the dragged card and cost orb.
- Positioned floating combat popups higher above unit plates so multi-hit enemy turns never overlap HP bars.

### v0.2.2 (Drag Pill Polish)
- Fixed `"Release to Play"` pill being occluded by the lifted card transform while dragging Self/AoE cards.

### v0.2.1 (Attack/Defense Animations & Draggable Shield/Skill Cards)
- Self & AoE cards (e.g. *Iron Guard*, *Shadow Step*, *Crimson Whirlwind*) now smoothly follow the cursor/finger while dragging with a `"Release to Play"` indicator above the play line.
- Added attack & defense combat animations: hero lunge-right + diagonal SVG slash arc on enemy hits, glowing shield aura ring on Block gain and blocked enemy hits, enemy lunge-left on attacks, and clear floating feedback (`🛡 Blocked X!`, `🛡 X · -Y HP`, `-Y HP`) + 2-action combat ticker.

### v0.2.0 (Painted Dark-Fantasy Art & Slay-the-Spire Controls)
- Added a cohesive 21-piece **"Ashen Ink & Ember"** painterly WebP art pack (~1.0 MB total): Bonfire sanctuary & 2 biome battle backdrops, 2 hero sprites, 8 enemy/boss sprites with transparent alpha blending, and 8 painted card illustrations inside ornate gothic frames with rarity gems.
- Implemented Slay-the-Spire style controls: gently fanned card hand, mouse & touch **drag-to-target with curved SVG targeting arrow** (turns crimson when locked onto an enemy), and drag-up-to-play for Self/AoE cards (with tap/click fallback preserved).
- Added lightweight combat animations: idle breathing on sprites, floating damage/block/poison/doom/heal numbers, and hit-shake + flash on damage.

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
