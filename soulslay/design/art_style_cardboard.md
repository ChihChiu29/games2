# Soulslay Art Direction Bible — True Physical Layered Cardboard Shadowbox

**Golden Master Reference:** `soulslay/src/public/art/bg_outskirts.webp`

> Every visual asset in Soulslay — backgrounds, heroes, enemies, bosses, relics, cards, and UI — must belong to the **same physical world**: a handcrafted **Dark Gothic Corrugated Cardboard & Layered Craft-Paper Shadowbox Diorama** (*Tearaway* × *Dark Souls* × *Inscryption* tabletop puppet theater).

---

## 1. Core Material & Craft Identity (Non-Negotiable)

| Attribute | Required Craft Specification | Forbidden / Drift Indicators |
|---|---|---|
| **Primary Materials** | Heavy matte charcoal/slate/taupe/kraft cardstock, raw corrugated cardboard (visible fluted edges on thick architectural/structural cuts), aged parchment paper, muted hammered-brass/copper foil paper accents. | Glossy digital painting, smooth 3D CGI plastic, airbrushed photorealism, painterly oil brushstrokes. |
| **Construction** | Physical cut-and-stacked paper layers (3–7 overlapping depth planes), crisp scissor/blade-cut edges, micro-bevels showing tan kraft core along cut edges, tiny brass paper brads/pins at joints where appropriate. | Flat 2D cartoon black ink outlines, cream/beige vinyl sticker rims around characters, cel-shading. |
| **Lighting & Shadows** | Warm directional diorama stage lighting + **physical cast drop shadows** thrown by upper paper layers onto lower paper layers; **backlit cutout glow** (warm amber, ember-orange, crimson, sickly emerald, spectral cyan) shining *through* cut apertures (eyes, lanterns, cracks, runes, eclipses). | Flat ambient lighting, neon lens flares, soft airbrushed magic halos with no paper cutout source. |
| **Color Palette** | Muted dark charcoal (`#1a1716`), weathered slate (`#3c3937`), raw kraft brown (`#7a6650`), warm bone parchment (`#c9bca6`), accented by focused warm lantern ember (`#f29b38`), dried blood crimson (`#9e2a22`), or class-signature backlit glow. | Oversaturated RGB primaries, muddy gray-black void with no paper texture, high-gloss specular highlights. |
| **Texture** | Subtle matte fibrous paper grain & tiny recycled paper flecks visible across every cut shape. | Smooth digital gradients, noisy photographic grunge overlays. |

---

## 2. Asset Class Specifications & Prompt Templates

### A. Heroes (6), Enemies (37), Bosses (20) — *Layered Cardboard Standee Puppets*
- **Format:** Transparent RGBA `.webp`, `512×512` (or `512×640` portrait), full-body standing pose grounded cleanly at the bottom edge (~6–8% margin), **zero** cream sticker rim, **zero** cast floor shadow baked into the sprite (the game renders a dynamic grounded shadow on the stage floor).
- **Proportions:** Expressive miniature tabletop/puppet proportions (~3.5 to 4.5 heads tall — heroic silhouette readability, chunky crafted armor plates & weapons that look genuinely cut from thick cardstock, never hyper-realistic anatomy).
- **Prompt Core:**
  > *"Handcrafted 3D physical layered dark cardboard and heavy matte craft-paper puppet figurine of [SUBJECT], matching a gothic corrugated-cardboard shadowbox diorama aesthetic. Constructed from stacked, scissor-cut pieces of charcoal, weathered slate, raw kraft brown, and aged parchment cardstock with visible cut paper edges, matte paper grain, and physical micro-shadows between overlapping paper layers. Small warm backlit paper-cut glow in [EYES/EMBER/WEAPON DETAIL]. Crisp isolated cutout silhouette on a pure solid chroma-magenta (#FF00FF) or pure white studio background for clean alpha extraction, NO cream sticker border, NO 2D black cartoon ink outlines, NO glossy CGI, NO baked floor shadow, full body standing firmly on both feet facing [RIGHT for heroes / LEFT for enemies]."*

### B. Relics (131) — *Layered Papercraft Charms & Tokens*
- **Format:** Transparent RGBA `.webp`, `256×256`, centered with ~10% breathing margin, bold silhouette readable down to `28×28` px.
- **Prompt Core:**
  > *"Handcrafted miniature 3D layered dark cardboard and heavy craft-paper relic charm of [SUBJECT]. Built from 3 to 5 stacked cut layers of matte charcoal, weathered kraft brown, bone parchment, and muted antique-brass foil paper with visible tan cut-cardboard edges, tactile fibrous paper grain, and crisp physical paper-on-paper cast shadows. [BACKLIT ACCENT] glowing softly from behind a paper cutout layer. Front-facing centered icon on a clean solid background for transparent alpha cutout, NO sticker outline, NO glossy 3D render, NO text or frame."*

### C. Cards (~219) — *Miniature 3D Paper-Cut Shadowbox Dioramas*
- **Format:** `400×300` (4:3 landscape) `.webp`, edge-to-edge diorama scene (no internal card border or text).
- **Composition:** Foreground dark paper frame/silhouette → midground layered cardboard subject in dramatic action → background cut-paper gothic architecture/sky with warm backlit aperture glow — directly mirroring `bg_outskirts.webp` in miniature.
- **Prompt Core:**
  > *"Miniature 3D layered dark cardboard and heavy craft-paper shadowbox diorama scene depicting [CARD ACTION/SUBJECT], in the exact physical papercraft style of a dark gothic corrugated-cardboard stage theater. Multiple stacked depth layers of cut charcoal, slate, raw kraft brown, and aged parchment cardstock with visible corrugated/cut paper edges, fibrous matte paper texture, physical cast shadows between paper planes, and dramatic warm backlit glow shining through paper cutouts. Strong focal silhouette readable at small card-art size, NO text, NO borders, NO glossy digital painting, NO 2D cartoon outlines."*

### D. Battle Backgrounds (14) — *Gothic Shadowbox Stage Dioramas*
- **Format:** `16:9` widescreen `.webp` (`1344×768` or `1280×720`), framed by corrugated gothic side proscenium arches, with a clear, level miniature stone-cardboard stage floor along the lower ~18–22% of the frame.
- **Golden Master:** `bg_outskirts.webp` (already locked). Audit remaining 13 `bg_*.webp` files to confirm consistent cardboard craft.

### E. UI & Menus — *"Dark Paperverse" Hybrid Craft (*Book of Demons* × Gothic Shadowbox)*
- **Core Principle:** Every interactive control must feel like a **physical paper/cardboard object resting on the tabletop stage**, never a flat vector SVG or CSS rectangle. Borrow *Book of Demons*'s physical papercraft affordances while keeping Soulslay's dark gothic charcoal/kraft/crimson/amber palette.
- **No flat CSS rectangles, no `1px` web hairlines, no smooth digital gradients, no generic glassmorphism.**
- **Required Physical Craft Textures (`src/public/art/ui/`):**
  1. `ui_btn_cardstock_9slice.webp` — Heavy dark charcoal/umber corrugated cardstock button plate with hand-cut slightly irregular bevel edges, visible tan kraft core, fibrous matte paper grain, and muted hammered-brass corner brads (safe inner padding so brads never overlap text).
  2. `ui_end_turn_wax_seal.webp` — Heavy die-cut dark cardstock & embossed dried-crimson wax-seal token for the combat `End Turn` action, with warm backlit ember edge when ready and dimmed matte slate when enemy turn is active.
  3. `ui_back_bookmark.webp` — Folded dark kraft-paper ribbon / swallowtail-notched bookmark tab anchored flush to the top-left viewport edge for all `Back` / `Return` controls.
  4. `ui_dialog_folio.webp` — Pinned deckled parchment / dark layered folio sheet with torn/hand-cut borders and subtle crease shadows for unified modals, events, rewards, shops, and bonfire overlays.
- **Tactile Interaction Physics:**
  - **Rest state:** Crisp multi-layer cast shadow (`2–4px` offset) grounding the paper piece above the stage.
  - **Hover state:** Physical "paper lift" (`translateY(-2px)`, deeper softer cast shadow, subtle warm ember rim highlight).
  - **Active / Pressed state:** Physical "push-down" (`translateY(1px)`, tight compressed shadow, slight darken) so clicks feel like pressing a die-cut cardboard token.
- **Combat HUD Bars & Plaques:** HP bars, Block shields, Energy orbs, and Status badges use layered cut-paper ribbons, stitched/pinned dark cardstock plates, and warm backlit cutout numerals rather than flat rounded pills.

---

## 3. Archiving & Migration Policy

1. **Never delete old art without archiving first.** Before overwriting any existing asset in `soulslay/src/public/art/`, copy/move the replaced file into:
   - `soulslay/img_repo/realistic_v1/heroes/`
   - `soulslay/img_repo/realistic_v1/enemies/`
   - `soulslay/img_repo/realistic_v1/bosses/`
   - `soulslay/img_repo/realistic_v1/relics/`
   - `soulslay/img_repo/realistic_v1/cards/`
2. Log every archived batch in `soulslay/img_repo/INDEX.md`.
3. **Vertical Slice Gate:** Always generate and get user visual approval on a 16-asset Vertical Slice (6 Heroes + Cultist + Hollow Soldier + 4 Relics + 4 Cards) before running the full ~410-asset conversion.

---

## 4. Visual QA Checklist (Required Per Asset)
- [ ] **Material fidelity:** Clearly reads as physical cut/layered matte cardboard & craft paper (matches `bg_outskirts.webp`).
- [ ] **No drift:** Zero glossy photoreal painting, zero 2D cartoon black ink outlines, zero cream vinyl sticker border.
- [ ] **Clean alpha (sprites & relics):** Zero background halo, zero clipped limbs/tips, feet cleanly aligned near bottom edge.
- [ ] **Silhouette & readability:** Subject unmistakably matches its card/relic/enemy description at actual in-game display size.
