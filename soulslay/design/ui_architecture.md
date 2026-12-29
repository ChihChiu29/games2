# Soulslay Unified UI & Dialog Architecture

> **Goal:** Every screen, overlay, and dialog in Soulslay must share one cohesive dark-fantasy visual language—borderless theatrical stages, painted medallions with light/mist, dynamic centering, and zero officeware boxes—built on **3 page/dialog templates** and **6 shared primitives** so new screens never reinvent layout or styling.

---

## 1. Visual Design Principles

1. **Zero Officeware:** No rectangular gray-bordered modal cards, no spreadsheet/settings-style horizontal list rows, no generic pill badges or browser-default buttons.
2. **Dynamic Centering:** Stages never reserve hardcoded slots for optional rewards/choices. Whether a stage has 1, 2, or 3 items, the layout dynamically centers what is present (a solo item scales up as the centerpiece).
3. **Floating Medallions & Painted Art:** Interactive offerings, relics, and services float directly over the darkened biome backdrop with a glowing aura, optional rotating sun-rays, and hand-painted `.webp` artwork (`RelicArtIcon`, `./art/attrs/*.webp`, `./art/bonfire/*.webp`).
4. **Universal `HoverPreview`:** Keywords, curses, relics, cards, and attributes use the single `HoverPreviewProvider` portal everywhere (Combat, Events, Rewards, Shop, Bonfire, Class Select)—never duplicated custom tooltips.
5. **Responsive Clearance:** All full-screen stages respect `.top-hud` (`44px` height; `padding-top >= 46px` on compact `<= 620px` viewports) with zero pairwise overlap and zero viewport clipping.

---

## 2. The 3 Unified Templates

### Template A: `SpoilsStage` (`src/ui/components/SpoilsStage.tsx`)
**Purpose:** Full-screen dramatic ceremony, encounter, or outcome (no top-left back arrow; exits via bottom `RitualButton`s).
- **Anatomy:**
  - `backdropUrl` + tone vignette (`gold` | `crimson` | `spectral` | `ember`)
  - Sweeping `.spoils-mist-band` header (`heading`, optional `subtitle`)
  - Dynamically centered `.spoils-theater` (`data-award-count`, `.is-solo-award` when count === 1)
  - Optional bottom `.spoils-actions` holding `RitualButton`s
- **Consumers:**
  - `RewardScreen` (Combat Victory, Treasure, Chest)
  - `EventScreen` (both Choice stage and Outcome stage)
  - `VictoryScreen` (Lord of Ash Slain)
  - `DeathScreen` *(refactor target — `tone="crimson"`, Bloodstain `EmblemBadge`, bottom `Awaken at Bonfire` `RitualButton`)*

### Template B: `SanctuaryStage` (`SanctuaryHeader` + open stage in `DialogPrimitives.tsx`)
**Purpose:** Full-screen persistent hub or merchant where the player browses multiple actions and navigates back via the large top-left `← Back` button.
- **Anatomy:**
  - `SanctuaryHeader` (`backLabel`, `onBack`, ornate centered crest title)
  - Open biome-backed theatrical stage hosting `OfferingMedallion`s, card shelves, or sub-views
- **Consumers:**
  - `BonfireScreen` (Hub, Level Up, Reliquary, Forge, Warp)
  - `ShopScreen` *(refactor target — card shelf on top + centered `OfferingMedallion` row below for Relics & Purify in Ash)*

### Template C: `OverlayStage` (`src/ui/components/DialogPrimitives.tsx`)
**Purpose:** Any modal or ritual overlay displayed *above* the current screen (deck/pile inspection, confirmation rituals, in-combat card pickers, lore/relic inspection).
- **Anatomy:**
  - Full-viewport dark-mist backdrop (`dismissible` controls backdrop click & `Escape` key; respects `modalOpen` to avoid double-closing nested overlays)
  - Sweeping ritual heading (`.forge-ritual-heading`) + optional subtitle/pip indicator
  - Centered content slot (fanned cards, scrollable card grid, or artifact showcase)
  - Bottom `.forge-ritual-actions` holding `RitualButton`s (no ad-hoc corner `✕` buttons unless explicitly needed on touch)
- **Consumers:**
  - `CardConfirmRitual` (Bonfire Reinforce/Purify & Shop Purify confirmation)
  - Shop Purify Deck Picker
  - `DeckModal` & `PileModal` *(refactor target — replaces `.grimoire-spread-backdrop` + adds ESC support)*
  - `CombatScreen` `pendingChoice` *(refactor target — `dismissible={allowZero}` + fanned card spread + `RitualButton` confirm)*
  - `InspectPopover` *(refactor target — uses `OverlayStage` backdrop/ESC handling while preserving click-anywhere-to-close & drop-card tray)*

---

## 3. The 6 Shared Primitives

| Primitive | Location | Purpose | Replaces |
| :--- | :--- | :--- | :--- |
| **`OfferingMedallion`** *(new)* | `DialogPrimitives.tsx` | Floating painted-art medallion with rotating sun-rays, radial halo, sculpted title, effect/price line, sold/disabled state, and `HoverPreview` hooks (`tone`: `gold` \| `crimson` \| `emerald` \| `spectral`). | `.event-shrine-offering`, `.shop-relic-item` horizontal bars, duplicate relic/service tiles. |
| **`EmblemBadge`** *(generalizes `SpoilsSoulEmblem`)* | `SpoilsStage.tsx` | Graphical crest + rays + halo + bold counter + caption (`kind`: `souls` \| `bloodstain` \| `level` \| `wins`). | Plain `.spoils-token-gold` pills in `VictoryScreen`, `.bloodstain-whisper-scroll` text strip in `DeathScreen`. |
| **`RitualButton`** | `DialogPrimitives.tsx` | Sole CTA button (`variant`: `gold` \| `crimson` \| `ghost`, optional `flanked` swords). | `.combat-choice-confirm-btn`, ad-hoc modal close buttons. |
| **`CardConfirmRitual`** | `DialogPrimitives.tsx` | Before/after card comparison modal built on `OverlayStage` + `RitualButton`. | Already shared by Bonfire Forge & Shop Purify. |
| **`HoverPreview`** | `HoverPreview.tsx` | Unified hover callout portal for cards, relics, statuses, and attributes. | Any raw `title=""` tooltips on shop relics or event choices. |
| **`WhisperToast`** *(new)* | `DialogPrimitives.tsx` | Subtle dark-fantasy mist ribbon for transient notifications. | Plain boxed `.toast-banner` in `App.tsx`. |

---

## 4. Complete Page & Dialog Audit Matrix

| Screen / Dialog | File | Target Template | Target Primitives | Status |
| :--- | :--- | :--- | :--- | :--- |
| **TitleScreen** | `TitleScreen.tsx` | Standalone Diorama | Custom canvas fire + hero lineup | Done |
| **ClassSelectScreen** | `ClassSelectScreen.tsx` | Standalone Diorama | `CardView`, `RelicArtIcon`, `InspectPopover` | Done |
| **WorldMapScreen** | `WorldMapScreen.tsx` | Standalone Map Canvas | `TopHud`, `WhisperToast` | Done |
| **CombatScreen (Arena)** | `CombatScreen.tsx` | Standalone Arena | `CombatHud`, `CardView`, `HoverPreview` | Done |
| **Combat `pendingChoice`** | `CombatScreen.tsx` | **`OverlayStage`** | `CardView`, **`RitualButton`** | **Refactor** |
| **RewardScreen** | `OverlayScreens.tsx` | `SpoilsStage` | `EmblemBadge` (Souls), `RelicArtIcon`, `CardView`, `RitualButton` | Done |
| **EventScreen** | `OverlayScreens.tsx` | `SpoilsStage` | **`OfferingMedallion`**, `EmblemBadge`, `HoverPreview`, `RitualButton` | Done (adopt `OfferingMedallion`) |
| **VictoryScreen** | `OverlayScreens.tsx` | `SpoilsStage` | **`EmblemBadge`** (Souls, Level, Wins), `RitualButton` | **Refactor** (replace pill badges) |
| **DeathScreen** | `OverlayScreens.tsx` | **`SpoilsStage` (`crimson`)** | **`EmblemBadge`** (Bloodstain), `RitualButton` | **Refactor** |
| **ShopScreen** | `OverlayScreens.tsx` | `SanctuaryHeader` + Open Stage | `CardView`, **`OfferingMedallion`** (Relics + Purify w/ painted art + `HoverPreview`), `OverlayStage`, `CardConfirmRitual` | **Refactor** |
| **BonfireScreen** | `BonfireScreen.tsx` | `SanctuaryHeader` + Open Stage | Painted medallions, `CardConfirmRitual`, `HoverPreview` | Done |
| **DeckModal / PileModal** | `OverlayScreens.tsx` | **`OverlayStage`** | `CardView`, **`RitualButton`** | **Refactor** |
| **InspectPopover** | `OverlayScreens.tsx` | **`OverlayStage`** (frameless) | `RelicArtIcon` + sun-rays, `CardView` | **Refactor** (unify ESC/backdrop) |
| **Toast Banner** | `App.tsx` | — | **`WhisperToast`** | **Refactor** |

---

## 5. Refactor Rollout Plan

1. **Primitives Pass (`DialogPrimitives.tsx` + `SpoilsStage.tsx` + `styles.css`):**
   - Extract `OfferingMedallion` from `EventScreen`'s verified `.event-shrine-offering` styles (adding price tag, `sold`/`used` wax stamp, and `HoverPreview` support).
   - Extend `OverlayStage` with `dismissible?: boolean` (default `true`) and optional `heading` / `actions` slots.
   - Generalize `SpoilsSoulEmblem` into `EmblemBadge` supporting `souls`, `bloodstain`, `level`, and `wins` crests.
   - Add `WhisperToast` component.
2. **Screen Unification Pass (`OverlayScreens.tsx`, `CombatScreen.tsx`, `App.tsx`):**
   - **ShopScreen:** Replace horizontal `.shop-relic-item` list rows with centered `OfferingMedallion` pedestals (using `./art/bonfire/forge.webp` for *Purify in Ash* and wiring `HoverPreview` to every shop relic).
   - **DeathScreen:** Migrate onto `SpoilsStage` (`tone="crimson"`) with a graphical `EmblemBadge` for Dropped Souls / Bloodstain.
   - **VictoryScreen:** Replace `.spoils-token-gold` `Lv.` / `Wins` pills with graphical `EmblemBadge`s alongside Souls Earned.
   - **DeckModal / PileModal & InspectPopover:** Migrate onto `OverlayStage` + `RitualButton` (unified ESC & backdrop behavior).
   - **CombatScreen `pendingChoice`:** Migrate shell & confirm CTA onto `OverlayStage` (`dismissible={false}`) + `RitualButton`, keeping the fanned cards, wax seals, and selection pips.
   - **App.tsx Toast:** Migrate `.toast-banner` to `WhisperToast`.
3. **Verification:**
   - `tsc --noEmit && npx vitest run && npm run build`.
   - Fresh independent Playwright QA across `1280×800` and `900×540` covering **ShopScreen**, **DeathScreen**, **VictoryScreen**, **Deck/PileModal**, **InspectPopover**, and **Combat `pendingChoice`** until **0 issues**.
