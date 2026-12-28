# Soulslay — UI & UX Design Bible (`gen_ui.md`)

## Design Principles

1. **This is a GAME, not a presentation or office software.** Never use typical web/SaaS/office UI patterns—prefer vivid, lively, tactile, graphical ways to show info:
   - **Zero system sans-serif chrome:** Use antique book-serif (`Crimson Pro` / `Georgia`) & display serif (`Cinzel`)—never `Inter` or `system-ui` dashboards.
   - **No Rectangular Menus (Hand-Drawn / Hand-Cut Only):** No menu, altar folio, choice button, popover, stat plaque, or dropped-soul/bloodstain banner may ever be a plain rectangle (`border-radius` box). Every menu and interactive panel MUST use an organic hand-cut / deckled-parchment / notched-ribbon / carved-tablet silhouette (`clip-path` polygon, hand-drawn SVG frame, or wax seal) with custom dark-brass scrollbars.
   - **Zero HTML progress bars, Jira tag pills, or cookie-bar dialogs:** Represent relic merge progress with **glowing Soul-Gem diamond pips**, attribute growth with **sigils + segmented brass pips + a live pulsing Hero standee**, and confirmations as clean borderless whispers.
   - **Zero OS emojis in HUD/cards/combat:** Use custom hand-inked SVG game glyphs (`HeartIcon`, `SoulFlameIcon`, `BloodDropIcon`, `EnergyOrbSvg`, `RelicArtIcon`, `CardStackIcon`, and all 58 `StatusSigilIcon` SVGs).
2. **Do not add a UI component unless it's for a good reason.** Every element on screen must earn its space—if information can live directly on the world, character, card, or map, don't add another bar, box, pill, or modal.
3. **Icons & Silhouettes First, Details on Examination:** Communicate at a glance with vivid iconography and distinct shapes; tuck math, rules, and drop tables behind touch-friendly inspection.
4. **Zero Mental Math & Clear Feedback:** Show live effective damage, incoming damage vs. Block, lethal indicators, Before → After previews, and vivid outcome showcases—never mutate state silently.
5. **Lively, Readable Pacing:** Snappy player combos, sequential spotlighted enemy turns (`1×`/`2×`), and strict layering where cards always sit above the battlefield.

---

## 1. Visual Theme: Dark Paper Cardboard ("Dark Paper Mario")

Soulslay uses a unified **Gothic Paper-Craft Diorama** aesthetic (Paper Mario × Dark Souls):
- **Layered Cardboard Theater Stage & Explicit Per-Background Ground-Y Rule:** Combat arenas and the Bonfire sanctuary are hand-cut dark-fantasy pop-up dioramas. **Never guess character vertical placement based on viewport form factor:** every battle background MUST declare an explicit `groundYPercent` (measured from the top of the background's painted floor) plus balanced `heroXPercent` (inward from the left edge, ~`23%`) and `enemyRightPercent` (~`14%`) in `BIOME_STAGE_VARIANTS` (`artMap.ts` — 12 bespoke arenas, 2 per biome, deterministically assigned per map location `nodeId` via `getBiomeStageSpec` / `getBiomeBg`), and `.combat-arena` MUST anchor Hero, Osty, and Enemy feet directly to that exact `groundYPercent` with crisp contact shadows.
- **Paper-Cutout Standees & Universal Size Rescaling:** Heroes, Osty, and enemies are simplified, expressive grimdark **matte cardstock standees** with bold hand-inked silhouettes, crisp **pale-parchment cutout edges**, and tabletop drop shadows. All 6 playable heroes (`HERO_SPRITE_SCALES`) and all 48 enemies/bosses (`ENEMY_SPRITE_SCALES`) use opaque-fill-normalized visual height tiers (small critters `92–112px` < heroes/humanoids `134–154px` < elites `162–188px` < towering bosses `184–232px`) with a unified `--stage-scale` responsive multiplier (`0.68` on mobile/480p).
- **360 StS 1+2 Cards (Class-Specific Pools) & 48/48 Unique Bespoke Enemy Standees:** Strictly type-separated semantic card art (Skills never receive weapon/dagger art; Attacks never receive shield/prayer art), class-filtered combat/shop/chest/drop pools (`isCardInClassPool`), and 100% unique bespoke Dark Paper Cardboard standees across all 48 enemies and bosses (enforced by automated tests).
- **Matte Cardstock UI Chrome:** Warm charcoal/kraft panels (`#221c19`), crisp parchment borders (`#574a3e` / `#b7a387`), hard tabletop shadows (`0 3px 0 #090708`), zero glossy SaaS blur pills or OS emojis in headers.
- **2.5D Paper-Craft Motion Language:**
  - Gentle paper standee idle sway
  - **Cardboard lunge + tilt** on attack
  - **2.5D Paper-Mario crumple/flip wobble (`rotateY` + `skewX`)** on hit
  - **Staggered card pop-in** and springy hover lift

---

## 2. Canonical Z-Index Layering Stack

Every UI element MUST adhere to this strict z-index stack so interactive elements (especially cards) are **never** obscured by enemies, backgrounds, or decorative effects:

| Layer | `z-index` | Element(s) | Rules |
|---|---:|---|---|
| **0. Diorama Backdrop & Embers** | `0` | `.combat-arena`, `.ember-canvas` | Non-interactive (`pointer-events: none` on canvas). |
| **1. Battle Stage & Standees** | `2` | `.combat-arena`, `.hero-stage`, `.osty-companion-stage`, `.enemy-stage`, `.unit-plate`, `.intent-badge` | Hero, Osty, & enemy paper standees, shadows, HP bars, intents. Always **below** the hand and dragged cards. |
| **2. Unit Impact VFX** | `4–8` | `.vfx-svg` (attack/shield/doom/venom SVGs), `.vfx-anchor` (floating combat callouts) | Renders over standees/plates within the arena, strictly below lifted hand cards. |
| **3. Top HUD & Combat Whisper** | `15` | `.top-hud`, `.combat-float-header` | Borderless top ribbon, circular relic medallions (with proc flash), `1×/2×` speed toggle, floating turn/incoming whisper. |
| **4. Player Hand & Controls** | `25` | `.combat-bottom`, `.hand-row`, `.energy-medallion`, `.end-turn-btn` | **Strictly ON TOP of enemies and arena.** Fixed `min-height` so arena never jumps when hand empties. |
| **5. Focused Card & Keyword Stack** | `35–40` | `.game-card.illustrated-card:not(:disabled):hover`, `.selected`, `.dragging`, `.keyword-callout-stack` | Lifts cleanly above neighboring cards and enemies without clipping top-left cost gem. |
| **6. Turn Banner** | `45` | `.turn-banner` | Brief `"TURN X"` inked parchment ribbon on turn start (`pointer-events: none`). |
| **7. Targeting Arrow** | `60` | `.targeting-svg` | StS curved Bezier targeting arrow drawn over arena and hand. |
| **8. Floating Dragged Card** | `65–70` | `.floating-drag-card` (`65`), `.release-play-pill` (`70`) | Self/AoE card following cursor/finger; `"RELEASE TO PLAY"` banner strictly above the card and its cost gem. |
| **9. Toast & OTA Banner** | `80` | `.toast-banner` | Top-center tapered parchment ribbon below Top HUD (clickable to dismiss) so it never covers World Map travel controls, hand cards, or Bonfire actions. |
| **10. Modals & Inspect Popovers** | `95` | `.modal-backdrop`, `.modal-box`, `.inspect-card` | Deck/Pile Viewers, Forge Before→After confirmation, and touch Inspect Popovers. |

---

## 3. Screen-by-Screen UX Blueprint

### A. Combat Screen
- **Spatial Layout (16:9 Landscape):**
  - Left: Hero standee, Block badge, HP bar with **delayed golden trailing damage bar**, Stance, Defect Orbs / Regent Stars / Necrobinder Osty HUD, clickable SVG Status tags, Energy Orb + clickable `Draw` pile.
  - Right: 1–3 Enemy standees with clickable **live Intent badges** (clamped under `Intangible`, showing exact incoming damage + enemy's fixed `Drops:` list on tap), Boss Mechanic Counters (`Time Eater` `X/12` Time Warp clock & `Corrupt Heart` `remaining/200` Invincible cap meter), HP bars with trailing drain, clickable SVG Status tags, and target highlight ring.
  - Bottom (Layer 4, above stage): Fanned illustrated hand (`overflow: visible`, locked `min-height`) + smart `End Turn` button + clickable `Disc` / `Exh` piles + modal-aware keyboard hotkeys (`1–9`, `E`, `Esc`).
- **Live Combat Aids:**
  - **Color-Coded Card Numbers:** Boosted damage/block renders in **green** (`#7ef0b8`), weakened renders in **red** (`#ff7b7b`).
  - **Dynamic Keyword Callout Stack:** Selecting/hovering a card with keywords (`Doom`, `Wrath`, `Calm`, `Penance`, `Exhaust`, `Retain`, `Vulnerable`, `Weak`, `Frail`, `Poison`, `Bleed`) displays compact hand-cut parchment keyword callout chips with SVG sigils beside the hand — zero guesswork.
  - **Target-Hover Live Preview & `LETHAL` / `DOOM` Badges:** Dragging a single-target attack over an enemy updates the card's damage for that specific enemy and stamps a jagged crimson `LETHAL` badge if the hit will slay them; hero plate stamps a `DOOM` warning badge when player Doom ≥ remaining HP.
  - **Total Incoming Damage Whisper:** Borderless combat whisper showing combined enemy attack damage for the turn vs. current Block & Osty HP.
  - **Smart End Turn Highlight:** Glows warm ember-gold when 0 playable cards remain in hand.
  - **Insufficient-Energy Shake:** Tapping an unaffordable card shakes the Energy Orb with a brief red flash.

### B. World Map Screen (2.5D Free-Roam Continental Atlas)
- **6-Region Interconnected Dark-Fantasy Continent:** Full-bleed high-resolution terrain + 2.5D Paper-Mario architectural standees + walkability collision mask across all 6 biomes (`Exordium Outskirts`, `Overgrown Undercroft`, `The Sunken City`, `The Hive & Gloam`, `The Beyond Citadel`, `Glory & Abyssal Heart`).
- **Free-Roam Controls & Fog of War:**
  - **WASD / Arrow Keys (Web) + Virtual Joystick (Mobile):** Free movement constrained by the continent walkability mask. **True Zero-Preview Discovery-by-Triggering:** in `'normal'` mode, undiscovered enemies, elites, events, treasure chests, shops, and unlit bonfires show **nothing** on the map until triggered/entered; walking into trigger range immediately triggers combat / event / chest / first-time shop or kindles the bonfire (and marks it discovered for future visits). Active **boss arenas** are the sole exception, surrounded by swirling atmospheric boss fog curtains as your lantern nears them.
  - **Normal vs. DEV Mode:** Release default `'normal'` mode uses a layered drifting Fog-of-War mist overlay + 2-zoom toggle (`M` key only — never hijacks `Tab`; `Gaming 1× 2.5D` / `Overview`); `'dev'` mode reveals the entire atlas, enables free mouse-wheel zoom, and displays a live telemetry HUD.
  - **Spectral Mist Region Barriers:** Undefeated gate bosses seal the next region behind visible glowing Spectral Mist barriers and free-roam/fast-travel locks until slain.
  - **Bonfire Fast Travel:** Lit Bonfires allow instant fast travel across unlocked regions.

### C. Bonfire Hub Screen
- **Atmospheric Framing:** Full-bleed cardboard Bonfire diorama with hand-cut notched heraldic tabs and plaques.
- **Bonfire UX Features:**
  - **Card Forge Before → After Ritual:** Clicking a card shows a side-by-side **Current Card → Upgraded Card+** preview with exact stat changes and Soul cost before confirming.
  - **Altar of Embers Level-Up Plaques:** Each attribute plaque displays a plain-English description of its current active effect alongside brass progress pips and a live pulsing Hero standee.
  - **Relic Merge Soul-Gem Pips:** Glowing Soul-Gem diamond pips (`2/4` copies to Lv.3) + next-level value preview on hand-cut bronze plaques.
  - **Bonfire Rest Flash:** Warm amber screen glow + `"HP Restored · Minions Risen"` cue.

### D. Events, Rewards & Shop
- **Events:** Hand-cut deckled-parchment **Event Folio** with pointed choice ribbons, visual **Outcome Showcase** displaying actual gained Relic/Card, notched stat-delta tags, and a `320 ms` accidental double-tap guard on `"Return to Map"`.
- **Rewards:** Show explicit `"✓ Added <Card> to your deck!"` / `"Claimed ✓"` confirmation badges; warn softly if leaving an unclaimed Relic behind.
- **Shop:** Clear `"SOLD"` wax stamp, affordable/unaffordable visual contrast, `"Merges! Lv.X → Lv.Y"` preview on owned relics, and **Purify in Ash** single-use deck/Curse removal ritual.

---

## 4. Animation Choreography & Chaining System

### Core Pacing Principles
1. **Cause → Impact → Consequence:** Every action tells a readable mini-story: *Telegraph* → *Action (lunge/cast)* → *Impact (VFX + hit-stop wobble + popup + trailing HP drain)*.
2. **Non-Blocking Player Combos, Blocking Enemy/Phase Beats:** Player card plays animate asynchronously (`300–480 ms`) for snappy combo chaining; Enemy Turns & lethal transitions use a sequential queue (`enemyTurnBusy = true`) so every enemy is clearly understood one-by-one.
3. **Speed Control (`1×` Normal / `2×` Fast Mode):** Persistent Top HUD toggle scales all pacing beats by `0.5×` while preserving sequential clarity.

### Action-by-Action Presentation Table

| Action | Visual Choreography | Audio | Duration (1×) | Blocking? |
|---|---|---|---:|---|
| **Turn Start / Draw** | `"TURN X"` parchment banner + staggered card pop-in (`40 ms`/card) | Card rustle | `220 ms` | Non-blocking |
| **Player Attack Card** | Hero paper-lunge right → **typed Attack VFX SVG** (`slash`, `cleave`, `pierce`, `fire`, `venom`, `doom` bell, `oath` beam) → Enemy 2.5D paper-crumple wobble → `-X` popup + trailing HP drain | Slash / Poison | `360 ms` | Non-blocking |
| **Player Block / Skill** | Hero **hand-inked Shield Emblem SVG** + expanding ripple → `+X 🛡` popup | Shield clang | `520 ms` | Non-blocking |
| **Status Applied** | Target tint flash (venom green / doom violet / weak teal) → `+X Status` popup → instant live intent/card recalculation | Poison / Chime | `420 ms` | Non-blocking |
| **Relic Triggered** | Equipped Relic chip in Top HUD flashes gold & scales `1.24×` (`relic-proc-flash`) | Relic chime | `480 ms` | Non-blocking |
| **End Player Turn (Phase D)** | Hand clears (locked `.hand-row` height prevents arena jump) + Metallicize shield | Click | `240 ms` | **Blocking** |
| **Enemy Telegraph (Phase E.1)** | Acting enemy gets crimson spotlight + intent badge enlarges (`telegraphing-enemy`) | — | `180 ms` | **Blocking** |
| **Enemy Action (Phase E.2)** | Enemy paper-lunge left → Hero **Shield Emblem** (`🛡 Blocked X!`) OR **Cracked Shield Break** (`🛡 -X`) + incoming crimson slash + Hero 2.5D crumple (`-Y HP`) + trailing HP drain | Block / Break / Hit | `460 ms` | **Blocking** |
| **Lethal Hit / Boss Kill / Death** | Dramatic `400 ms` pause (on both Player Turn and Enemy Turn) so final slash/Doom kill lands cleanly before screen transition | Victory / Death bell | `400 ms` | **Blocking** |

---

## 5. Shell APK + GitHub OTA Architecture

- **`soulslay/src/VERSION` (Shell APK, `1.1`, `versionCode 11`):** Stable Capacitor wrapper (`MainActivity.load()` pre-boot `ServerPath`, `OtaUpdater.java` SHA-256 + Zip-Slip protection, `SoulslayOtaPlugin.applyUpdate()` user-triggered reload, `allowBackup="false"`).
- **`soulslay/src/CONTENT_VERSION` (OTA Content, `v4.x`, tracked in `src/CONTENT_VERSION`):** Full playable web/art/engine bundle packaged into non-LFS `soulslay/ota/v1/soulslay_ota.zip` + `manifest.json` served via GitHub raw URLs.
