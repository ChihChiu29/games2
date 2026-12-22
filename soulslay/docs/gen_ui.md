# Soulslay — Presentation, Animation Choreography & Paper-Cardboard UI Specification (`gen_ui.md`)

> **Core Philosophy:** Every screen, card, hit, and enemy turn exists to make the game **effortlessly readable, tactile, and alive**. The player should always understand *what* happened, *why* it happened, and *what* happens next — without needing to squint at a text log.

---

## 1. Visual Theme: Dark Paper Cardboard ("Dark Paper Mario")

Soulslay uses a unified **Gothic Paper-Craft Diorama** aesthetic (Paper Mario × Dark Souls):
- **Layered Cardboard Theater Stage:** Combat arenas and the Bonfire sanctuary look like hand-cut dark-fantasy pop-up book dioramas — layered charcoal cardstock arches, kraft-paper stone floors, and warm backlit ember glow.
- **Paper-Cutout Characters & Monsters:** Heroes and enemies are simplified, expressive grimdark **matte cardstock standees** with bold hand-inked silhouettes, crisp **parchment paper cut-out edges**, and subtle tabletop shadows.
- **Tactile Paper Cards:** Cards look like thick inked tarot/cardboard stock with torn/beveled borders, painted paper-craft vignettes, metallic wax-seal energy orbs, and gold-foil shimmer on reinforced (`+`) cards.
- **Paper-Craft Motion Language:** Instead of generic flat slides, units use **2.5D cardboard physics**:
  - Gentle paper standee idle sway
  - **Cardboard lunge + slight tilt** on attack
  - **2.5D Paper-Mario crumple/flip wobble (`rotateY` / `skewX`)** when taking damage
  - **Layered paper spring-lift** when hovering or dragging cards

---

## 2. Canonical Z-Index Layering Stack

Every UI element MUST adhere to this strict z-index stack so interactive elements (especially cards) are **never** obscured by enemies, backgrounds, or decorative effects:

| Layer | `z-index` | Element(s) | Rules |
|---|---:|---|---|
| **0. Diorama Backdrop & Embers** | `0` | `.art-backdrop`, `.ember-canvas` | Non-interactive (`pointer-events: none` on canvas). |
| **1. Battle Stage & Standees** | `2` | `.combat-arena`, `.hero-stage`, `.enemy-stage`, `.unit-plate`, `.intent-badge` | Hero & enemy paper standees, shadows, HP bars, intents. Always **below** the hand and dragged cards. |
| **2. Unit Impact VFX** | `4–8` | `.shield-aura-fx`, `.slash-fx-svg`, `.vfx-anchor` (floating combat callouts) | Renders over standees/plates within the arena, strictly below lifted hand cards. |
| **3. Top HUD & Combat Bar** | `15` | `.top-hud`, `.combat-topbar` | Persistent stats, equipped relic chips (with proc flash), Fast Mode toggle. |
| **4. Player Hand & Controls** | `25` | `.combat-bottom`, `.hand-row`, `.energy-orb`, `.end-turn-btn` | **Strictly ON TOP of enemies and arena.** Lifted/fanned cards always render over enemy standees/plates. |
| **5. Focused / Hovered Card** | `35` | `.game-card:hover`, `.game-card.selected`, `.game-card.dragging` | Straightens, scales, and lifts cleanly above neighboring cards and enemies. |
| **6. Targeting Arrow** | `60` | `.targeting-svg` | StS curved Bezier targeting arrow drawn over arena and hand. |
| **7. Floating Dragged Card** | `65–70` | `.floating-drag-card` (`65`), `.release-play-pill` (`70`) | Self/AoE card following cursor/finger; `"RELEASE TO PLAY"` pill strictly above the card and its cost orb. |
| **8. Toast & OTA Banner** | `80` | `.toast-banner` | Bottom-center (`pointer-events: none`) so it never covers Top HUD or Bonfire tabs. |
| **9. Modals** | `95` | `.modal-backdrop`, `.modal-box` | Deck Viewer and confirmation modals block background input cleanly. |

---

## 3. Animation Choreography & Chaining System

### Core Pacing Principles
1. **Cause → Impact → Consequence:** Every significant action is presented as a readable mini-story:
   - *Who is acting* (spotlight / telegraph) → *The action* (lunge / cast / shield dome) → *The impact* (slash / block clang / hit-stop wobble / damage popup / trailing HP bar drain).
2. **Non-Blocking Player Combos, Blocking Enemy/Phase Beats:**
   - **Player card plays** feel snappy and responsive (visual animations play asynchronously in `280–450 ms` without locking out your next card play so skilled players can chain combos fluidly).
   - **Enemy Turns & Phase Transitions** use a **sequential Animation Queue** (`enemyTurnBusy = true`) so Enemy #1 finishes its telegraph → lunge → impact beat *before* Enemy #2 begins.
3. **Speed Control (`1×` Normal / `2×` Fast Mode):**
   - A persistent `1× / 2×` speed toggle in the Top HUD scales all pacing delays by `0.5×` for veteran players while keeping sequential order 100% intact.

### Action-by-Action Presentation Table

| Action | Animation Choreography | Audio | Duration (1×) | Blocking? |
|---|---|---|---:|---|
| **Turn Start / Draw** | Staggered card pop-in (`40 ms` stagger per card) + `"TURN X"` subtle pulse | Card rustle | `220 ms` | Non-blocking |
| **Card Hover / Select** | Straighten to `0°`, lift `-16px`, scale `1.06`, warm ember paper edge glow | Soft tap | `140 ms` | Non-blocking |
| **Player Attack Card** | Hero paper-lunge right (`26px`, tilt `5°`) → diagonal inked slash SVG across target → Enemy paper-crumple wobble (`rotateY` + shake + crimson flash) → floating `-X` popup + **delayed HP drain trail** | Slash | `340 ms` | Non-blocking |
| **Player Block / Skill** | Hero cardboard shield dome pulse (icy blue ring) → floating `+X 🛡` popup | Shield clang | `480 ms` | Non-blocking |
| **Status Applied (Poison / Weak / Doom)** | Target tint flash (venom green / soul teal / violet bell) → floating status popup → **instant live intent/card recalculation** | Poison / chime | `400 ms` | Non-blocking |
| **Relic Triggered** | Equipped Relic chip in Top HUD flashes gold & scales `1.22×` (`relic-proc-flash`) | Subtle chime | `450 ms` | Non-blocking |
| **End Player Turn (Phase D)** | Hand sweeps to discard + Metallicize shield pulse | Click | `240 ms` | **Blocking** |
| **Enemy Telegraph (Phase E.1)** | Active enemy gets bright crimson spotlight + intent badge scales up (`acting-enemy`) so player sees *which* enemy is about to act | — | `180 ms` | **Blocking** |
| **Enemy Action (Phase E.2)** | Enemy paper-lunge left → Hero shield dome (`🛡 Blocked X!`) OR Hero paper-crumple shake (`🛡 X · -Y HP` / `-Y HP`) + HP drain trail | Block / Hit | `420 ms` | **Blocking** |
| **Between Enemies** | Brief settle beat so multi-enemy turns never blur together | — | `140 ms` | **Blocking** |
| **Victory / Boss Kill / Death** | Dramatic pause (`400 ms`) so final lethal hit / Doom kill / `"YOU DIED"` lands cleanly before transitioning screen | Victory / Death bell | `400 ms` | **Blocking** |

---

## 4. Intuitive UI & Controls Design

### Spatial Hierarchy (Single-Glance 16:9 Landscape)
- **Top Bar:** Who I am (`Class Lv.X`), My Life (`♥ HP`), My Currency (`✦ Souls` + `🩸 Bloodstain`), My Active Passives (`Relics`), Quick Tools (`1×/2×`, `Deck`, `🔊`, `Menu`).
- **Left Stage:** Hero standee + HP bar (with white/gold trailing damage bar) + Block badge + Stance + Buffs/Debuffs.
- **Right Stage:** 1–3 Enemy standees with **live effective Intent badges** floating directly above their heads (teal + struck-through base when Weakened; bright crimson when boosted).
- **Bottom Tray (Above Stage):** Glowing Energy Orb + Draw count (left), Fanned Illustrated Hand (center), `End Turn` button + Discard/Exhaust counts (right).

### Forgiving Dual-Mode Input (Mouse + Android Touch)
- **Single-Target Cards:** Drag to draw a curved Bezier targeting arrow (locks crimson over an enemy; release to play) **OR** tap card + tap enemy (single-tap auto-targets when only 1 enemy is alive).
- **Self & AoE Cards:** Drag upward — the card itself floats smoothly under your finger/cursor with a `"RELEASE TO PLAY"` badge above `72%` viewport height (drag back down to cancel) **OR** single-tap to play.
- **Zero-Clutter Inspection:** Hover/tap any Relic chip or status badge for exact live numbers; open `Deck` anytime to inspect all cards and upgrade levels.

---

## 5. Shell APK + GitHub OTA Content Architecture

To keep Android installs fast and effortless while iterating rapidly on cards, relics, art, and animations:
- **`soulslay/VERSION` (Shell APK, e.g. `1.0`):** Stable Capacitor Android wrapper containing `OtaUpdater.java` + offline fallback copy of `dist/`. Rarely needs reinstalling.
- **`soulslay/CONTENT_VERSION` (OTA Bundle, e.g. `0.3.0`):** The full playable web/art/engine bundle packaged into `soulslay/ota/v1/soulslay_ota.zip` with `soulslay/ota/v1/manifest.json` (SHA-256 verified) hosted on GitHub.
- **Offline-First Auto-Update:** The Shell boots instantly from local cache (or bundled fallback) with zero network requirement. When online, it silently checks GitHub `manifest.json` in the background, verifies SHA-256, extracts atomically, and activates the new content automatically!
