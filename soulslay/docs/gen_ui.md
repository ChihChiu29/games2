# Soulslay — UI & UX Design Bible (`gen_ui.md`)

## Design Principles

1. **This is a GAME, not a presentation or office software.** Never use typical web/SaaS/office UI patterns—prefer vivid, lively, tactile, graphical ways to show info:
   - **Zero system sans-serif chrome:** Use antique book-serif (`Crimson Pro` / `Georgia`) & display serif (`Cinzel`)—never `Inter` or `system-ui` dashboards.
   - **Zero plain HTML rectangles, dashed dropzones, or OS scrollbars:** Every button is a hand-cut pointed StS banner or borderless engraved link; rugs and folios use chamfered tapestry/parchment silhouettes and custom dark-brass scrollbars.
   - **Zero HTML progress bars, Jira tag pills, or cookie-bar dialogs:** Represent relic merge progress with **glowing Soul-Gem diamond pips**, attribute growth with **sigils + segmented brass pips + a live pulsing Hero standee**, and confirmations as clean borderless whispers.
   - **Zero OS emojis in HUD/cards:** Use custom hand-inked SVG game glyphs (`HeartIcon`, `SoulFlameIcon`, `BloodDropIcon`, `EnergyOrbSvg`, `RelicArtIcon`, `CardStackIcon`).
2. **Do not add a UI component unless it's for a good reason.** Every element on screen must earn its space—if information can live directly on the world, character, card, or map, don't add another bar, box, pill, or modal.
3. **Icons & Silhouettes First, Details on Examination:** Communicate at a glance with vivid iconography and distinct shapes; tuck math, rules, and drop tables behind touch-friendly inspection.
4. **Zero Mental Math & Clear Feedback:** Show live effective damage, incoming damage vs. Block, lethal indicators, Before → After previews, and vivid outcome showcases—never mutate state silently.
5. **Lively, Readable Pacing:** Snappy player combos, sequential spotlighted enemy turns (`1×`/`2×`), and strict layering where cards always sit above the battlefield.

---

## 1. Visual Theme: Dark Paper Cardboard ("Dark Paper Mario")

Soulslay uses a unified **Gothic Paper-Craft Diorama** aesthetic (Paper Mario × Dark Souls):
- **Layered Cardboard Theater Stage & Explicit Per-Background Ground-Y Rule:** Combat arenas and the Bonfire sanctuary are hand-cut dark-fantasy pop-up dioramas. **Never guess character vertical placement based on viewport form factor:** every battle background MUST declare an explicit `groundYPercent` (measured from the top of the background's painted floor) plus balanced `heroXPercent` (inward from the left edge, ~`23%`) and `enemyRightPercent` (~`14%`) in `BIOME_STAGE_SPECS` (`artMap.ts`), and `.combat-arena` MUST anchor both Hero and Enemy feet directly to that exact `groundYPercent` with crisp contact shadows.
- **Paper-Cutout Standees:** Heroes and enemies are simplified, expressive grimdark **matte cardstock standees** with bold hand-inked silhouettes, crisp **pale-parchment cutout edges**, and tabletop drop shadows.
- **30/30 Unique Card Artworks:** Every single card has its own unique Dark Paper Cardboard vignette — zero reused card art (enforced by automated test).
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
| **0. Diorama Backdrop & Embers** | `0` | `.art-backdrop`, `.ember-canvas` | Non-interactive (`pointer-events: none` on canvas). |
| **1. Battle Stage & Standees** | `2` | `.combat-arena`, `.hero-stage`, `.enemy-stage`, `.unit-plate`, `.intent-badge` | Hero & enemy paper standees, shadows, HP bars, intents. Always **below** the hand and dragged cards. |
| **2. Unit Impact VFX** | `4–8` | `.vfx-svg` (attack/shield/doom/venom SVGs), `.vfx-anchor` (floating combat callouts) | Renders over standees/plates within the arena, strictly below lifted hand cards. |
| **3. Top HUD & Combat Whisper** | `15` | `.top-hud`, `.combat-float-header` | Borderless top ribbon, circular relic medallions (with proc flash), `1×/2×` speed toggle, floating turn/incoming whisper. |
| **4. Player Hand & Controls** | `25` | `.combat-bottom`, `.hand-row`, `.energy-orb`, `.end-turn-btn` | **Strictly ON TOP of enemies and arena.** Fixed `min-height` so arena never jumps when hand empties. |
| **5. Focused Card & Keyword Stack** | `35–40` | `.game-card:not(:disabled):hover`, `.selected`, `.dragging`, `.keyword-callout-stack` | Lifts cleanly above neighboring cards and enemies without clipping top-left cost orb. |
| **6. Turn Banner** | `45` | `.turn-banner` | Brief `"TURN X"` inked parchment ribbon on turn start (`pointer-events: none`). |
| **7. Targeting Arrow** | `60` | `.targeting-svg` | StS curved Bezier targeting arrow drawn over arena and hand. |
| **8. Floating Dragged Card** | `65–70` | `.floating-drag-card` (`65`), `.release-play-pill` (`70`) | Self/AoE card following cursor/finger; `"RELEASE TO PLAY"` pill strictly above the card and its cost orb. |
| **9. Toast & OTA Banner** | `80` | `.toast-banner` | Top-center below Top HUD (`pointer-events: none`) so it never covers World Map travel strip, hand cards, or Bonfire actions. |
| **10. Modals & Inspect Popovers** | `95` | `.modal-backdrop`, `.modal-box`, `.inspect-card` | Deck/Pile Viewers, Forge Before→After confirmation, and touch Inspect Popovers. |

---

## 3. Screen-by-Screen UX Blueprint

### A. Combat Screen
- **Spatial Layout (16:9 Landscape):**
  - Left: Hero standee, Block badge, HP bar with **delayed golden trailing damage bar**, Stance & clickable Status tags, Energy Orb + clickable `Draw` pile.
  - Right: 1–3 Enemy standees with clickable **live Intent badges** (showing exact incoming damage + enemy's fixed `Drops:` list on tap), HP bars with trailing drain, clickable Status tags, and target highlight ring.
  - Bottom (Layer 4, above stage): Fanned illustrated hand (`overflow: visible`, locked `min-height`) + smart `End Turn` button + clickable `Disc` / `Exh` piles.
- **Live Combat Aids (Target UX Improvements):**
  - **Color-Coded Card Numbers:** Boosted damage/block renders in **green** (`#7ef0b8`), weakened renders in **red** (`#ff7b7b`).
  - **Dynamic Keyword Callout Stack:** Selecting/hovering a card with keywords (`Doom`, `Wrath`, `Calm`, `Penance`, `Exhaust`, `Retain`, `Vulnerable`, `Weak`, `Frail`, `Poison`, `Bleed`) displays compact parchment keyword callout chips beside the hand — zero guesswork.
  - **Target-Hover Live Preview & `☠ LETHAL` Badge:** Dragging a single-target attack over an enemy updates the card's damage for that specific enemy and stamps a `☠ LETHAL` badge if the hit will slay them.
  - **Total Incoming Damage Pill:** Shows combined enemy attack damage for the turn vs. current Block (e.g. `⚔ Incoming: 13 (🛡 10 → -3 HP)` or `🛡 Fully Blocked!`).
  - **Smart End Turn Highlight:** Glows warm ember-gold when 0 playable cards remain in hand.
  - **Insufficient-Energy Shake:** Tapping an unaffordable card shakes the Energy Orb with a brief red flash.

### B. World Map Screen
- **Full-Bleed StS Aged Parchment Scroll:** Warm weathered parchment fills the entire map viewport with hand-inked topography doodles, compass rose, borderless inked node icons, and hand-drawn ink rings—zero permanent sidebar box and zero dashed biome rectangles.
- **Interactive Navigation:**
  - **Pulsing Reachable Ring:** Adjacent nodes you can travel to right now gently pulse ember-ink so valid next moves pop immediately.
  - **Double-Tap-to-Travel:** Tap once to inspect a node in the compact floating bottom-center travel strip, tap again (or click the strip button) to travel immediately.
  - **Node Loot & Enemy Preview:** Selecting a Minion/Elite/Boss node shows which enemies wait there **and their fixed card drops** right in the floating travel strip so you can plan farming runs from the map.
  - **Locked Shortcut Preview:** Show locked one-way shortcuts as faint `🔒` dotted ink trails that unlock into active routes when cleared.
  - **Compact Map Legend:** Subtle bottom-left key (`🔥 Bonfire · ⚔ Minion · ☠ Elite · 👑 Boss · 🪙 Shop · ❓ Event · 🎁 Cache`).

### C. Bonfire Hub Screen
- **Atmospheric Framing:** Translucent dark cardstock panel framed so the glowing cardboard Bonfire diorama remains visible around it.
- **Planned Bonfire UX Upgrades:**
  - **Card Forge Before → After Modal:** Clicking a card shows a side-by-side **Current Card → Upgraded Card+** preview with exact stat changes and Soul cost before confirming.
  - **Level Up Before → After Previews:** Each attribute row displays exact next-point impact (e.g. `HP 86 → 92`, `Draw +12% → +18%`, `Focus 2/10 for +1 Energy`).
  - **Relic Merge Progress Bar:** Visual bar (`2/4 copies to Lv.3`) + next-level value preview (`Lv.1: +5 → Lv.2: +8`).
  - **Bonfire Rest Flash:** Warm amber screen glow + `"HP Restored · Minions Risen"` cue.

### D. Events, Rewards & Shop
- **Events:** Visual **Outcome Showcase** displaying actual gained Relic card (with effect & merge/equip badge), actual gained/upgraded `<CardView />`, stat-delta pills, and a `320 ms` accidental double-tap guard on `"Return to Map"`.
- **Rewards:** Show explicit `"✓ Added <Card> to your deck!"` / `"Claimed ✓"` confirmation badges; warn softly if leaving an unclaimed Relic behind.
- **Shop:** Clear `"SOLD"` stamp, affordable/unaffordable visual contrast, and `"Merges! Lv.X → Lv.Y"` preview on owned relics.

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

- **`soulslay/VERSION` (Shell APK, `1.1`, `versionCode 11`):** Stable Capacitor wrapper (`MainActivity.load()` pre-boot `ServerPath`, `OtaUpdater.java` SHA-256 + Zip-Slip protection, `SoulslayOtaPlugin.applyUpdate()` user-triggered reload, `allowBackup="false"`).
- **`soulslay/CONTENT_VERSION` (OTA Content, `0.5.2`):** Full playable web/art/engine bundle packaged into non-LFS `soulslay/ota/v1/soulslay_ota.zip` + `manifest.json` served via GitHub raw URLs.
