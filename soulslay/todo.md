# Soulslay — Anti-Officeware Visual & UX Audit Checklist

> **Core Design Principle:** *"This is a GAME, not office software / PowerPoint / SaaS."*
> **Target Aesthetic:** Dark Paper Mario (tactile layered cardboard & vellum) × Dark Souls (weathered iron, ember, bloodstain, solemn ink) × Slay the Spire (diegetic, zero-box, icon-first readability).

---

## P0: High-Impact Gameplay Screens

- [ ] **1. Defect Channeled Orbs & Empty Orb Sockets**
  - **Where:** `src/ui/screens/CombatScreen.tsx` (`hero-orbs-row`), `src/ui/styles.css` (`.orb-slot-empty`, `.orb-medallion`, `.orb-lightning`, `.orb-frost`, `.orb-dark`, `.orb-plasma`)
  - **Why it feels like officeware:** Plain `26px` CSS `border-radius: 50%` circles with 2-stop radial gradients and bare numbers; empty slots are generic `border: 1.5px dashed` circles. Reads like PowerPoint status dots or flowchart nodes.
  - **Game-like replacement:** Arrange orbs in a curved StS-style orbiting halo arc above the Defect standee using bespoke hand-inked SVG/painted sprites: crackling jagged lightning arcs, faceted crystalline frost shards, swirling void-eclipse dark cores, and solar plasma coronas — with engraved brass astrolabe sockets for empty slots and a gentle floating bob animation.

- [ ] **2. Plain Rounded-Pill HP Bars & Barber-Pole Danger Slice**
  - **Where:** `src/ui/screens/CombatScreen.tsx` (`hp-bar-wrap`, `hp-bar-track`), `src/ui/styles.css` (`.hp-bar-track`, `.hp-bar-fill`, `.hp-bar-trail`, `.hp-bar-danger-slice`)
  - **Why it feels like officeware:** `border-radius: 999px` Bootstrap/SaaS progress pills with a flat 2-stop red gradient and CSS `repeating-linear-gradient` candy stripes for incoming unblocked damage.
  - **Game-like replacement:** Sculpted iron-and-brass recessed health troughs with tapered metal end-caps, weathered crimson vitality fill with liquid sheen, riveted frost-iron armor plating overlay when Block > 0, and a flickering ember/blood-ink pulse over the threatened HP segment instead of CSS stripes.

- [ ] **3. Raw OS Emojis for Combat Statuses, Stances, Regent Stars & Necrobinder Bone Armor**
  - **Where:** `src/ui/glossary.ts` (`STATUS_GLOSSARY`, `STANCE_GLOSSARY`, `KEYWORD_GLOSSARY`), `src/ui/screens/CombatScreen.tsx` (`status-row`, `stars-crest`, `hp-bone-stamp`), `src/ui/styles.css` (`.status-tag`, `.stars-crest`, `.hp-bone-stamp`)
  - **Why it feels like officeware:** All 37 statuses and 4 stances render raw system Unicode emojis (`💧`, `💔`, `🌵`, `🕯`, `⚙`, `🏰`, `🦴`, `💥`, `🕊`), clashing violently with the hand-painted art. Watcher Stance is just text in the status list; Regent Stars is plain text `★ 3`; Necrobinder Bone Armor reuses the identical `ShieldIcon` as normal Block.
  - **Game-like replacement:**
    - Replace all OS emojis with cohesive hand-inked SVG status sigils (matching `RelicArtIcon` / `AttrSigilIcon`).
    - Render Watcher Stances as live diegetic full-body standee auras (Wrath = rising crimson flames, Calm = drifting teal lotus mist, Divinity = radiant golden rays, Penance = glowing brass scales).
    - Replace Regent `.stars-crest` with an engraved celestial astrolabe star-medallion beneath the energy orb.
    - Give Necrobinder Bone Armor a bespoke skeletal ribcage/skull-shield SVG crest (plus an optional miniature Osty skeletal token beside the hero).

- [ ] **4. Boxy Turn Banner & Pill-Shaped Lethal Warning Badges**
  - **Where:** `src/ui/screens/CombatScreen.tsx` (`turn-banner`, `lethal-badge`), `src/ui/styles.css` (`.turn-banner`, `.lethal-badge`)
  - **Why it feels like officeware:** `.turn-banner` is a literal dark brown HTML rectangle (`border-radius: 4px`, `border: 2px solid`) popping mid-screen like a web alert. `.lethal-badge` (`☠ LETHAL` / `☠ -18`) is a `border-radius: 4px` red rectangular pill.
  - **Game-like replacement:** Replace `.turn-banner` with a Dark Souls / StS horizontal sweeping mist-and-gold-filigree ribbon that wipes across the arena with ember sparks. Replace `.lethal-badge` with an unwrapped crimson hand-inked skull-and-fangs execution seal hovering directly beside the intent/HP bar with no box.

- [ ] **5. Generic End Turn Button, Flat Hand-Tray Seam & PowerPoint Targeting Arrow**
  - **Where:** `src/ui/screens/CombatScreen.tsx` (`end-turn-btn`, `combat-tray-backdrop`, `targeting-svg`), `src/ui/styles.css` (`.end-turn-btn`, `.combat-tray-backdrop`, `.combat-arena`)
  - **Why it feels like officeware:**
    - `End Turn` reuses the exact same generic `.btn` CSS polygon as modal buttons despite being the most-pressed control in combat.
    - `.combat-tray-backdrop` / `.combat-arena` meet at a rigid horizontal `border-top: 2px solid` line like a web app footer.
    - `.targeting-svg` is a single dashed `<path strokeDasharray="10 8">` with a flat `<polygon>` triangle — looks like a Miro/PowerPoint connector.
  - **Game-like replacement:**
    - Sculpt `End Turn` as a bespoke iron-and-brass wax-sealed clasp or war-bell medallion that ignites with golden flames when 0 playable cards remain.
    - Blend the battle floor into the card tray using an organic torn-parchment / carved-tabletop edge and soft atmospheric vignette instead of a hard 2px CSS rule.
    - Replace the dashed targeting line with a StS-style chain of glowing tapered rune-chevrons pulsing along the Bezier curve, snapping into a crimson reticle burst on enemy lock-on.

- [ ] **6. World Map Interact FAB Pill, Generic CSS Virtual Joystick & Bottom Nav Strip**
  - **Where:** `src/ui/screens/WorldMapScreen.tsx` (`map-interact-fab`, `virtual-stick-base`, `atlas-whisper-nav`, `atlas-mode-pill`), `src/ui/styles.css` (`.map-interact-fab`, `.map-interact-kbd`, `.virtual-stick-base`, `.virtual-stick-knob`, `.atlas-whisper-nav`, `.atlas-mode-pill`)
  - **Why it feels like officeware:**
    - `.map-interact-fab` is a Material Design `border-radius: 999px` pill with an HTML `<kbd>` keycap (`border-radius: 5px`).
    - `.virtual-stick-base` / `.virtual-stick-knob` are flat concentric CSS circles with a dashed ring — reads like a generic mobile web template.
    - `.atlas-whisper-nav` sits inside semi-transparent beige rectangles with raw OS emojis (`⚔`, `🗺`, `🕹`, `👑`, `🔥`) and a rounded-rect `.atlas-mode-pill`.
  - **Game-like replacement:**
    - Style the interact prompt as an unfurled parchment scroll banner with a wax-stamped `[E]` seal.
    - Rebuild the virtual joystick as an antique brass compass rose / astrolabe dial (cardinal N/S/E/W ticks, engraved degree markings, and a riveted amber navigation jewel knob).
    - Replace `.atlas-whisper-nav` boxes & OS emojis with unwrapped cartographer's ink-stamped SVGs (`CrownIcon`, `FlameIcon`, `CompassIcon`, `CrossedSwordsIcon`) and a folded map-corner toggle tab drawn directly onto the parchment.

- [ ] **7. Top HUD — SaaS Hamburger Icon & Bare Text Utility Toggles**
  - **Where:** `src/ui/components/TopHud.tsx` (`btn-game-mode`, `btn-speed`, `MenuBarsIcon`), `src/ui/components/GameIcons.tsx` (`MenuBarsIcon`), `src/ui/styles.css` (`.top-hud`, `.hud-ghost-btn`)
  - **Why it feels like officeware:** `MenuBarsIcon` is a standard 3-line web navbar hamburger; `DEV`/`FOG`, `1×`/`2×`, and `↻ vX.Y.Z` are bare text toggles sitting in a sticky flexbox header.
  - **Game-like replacement:** Replace the hamburger with an ornate brass grimoire/gear crest; replace `1×`/`2×` with a winged-hourglass / double-chevron sigil; replace `FOG`/`DEV` with a lantern-flame vs. all-seeing-eye cartographer emblem; add subtle corner brass filigree so the top strip reads as a forged game HUD.

---

## P1: Overlays & Popovers

- [ ] **8. Relic / Status / Intent Inspection Popover (`InspectPopover`)**
  - **Where:** `src/ui/screens/OverlayScreens.tsx` (`InspectPopover`), `src/ui/styles.css` (`.modal-backdrop`, `.inspect-card`)
  - **Why it feels like officeware:** Tapping any relic, status, enemy intent, or bloodstain blacks out the entire screen (`rgba(8, 6, 10, 0.82)`) and opens a centered dark CSS box (`.inspect-card`) with a flat gradient and top-right `✕` — textbook SaaS alert dialog interrupting combat flow.
  - **Game-like replacement:** Replace the blocking modal with a tactile **parchment/vellum lore-slip** (weathered scroll frame with brass corner rivets, an enlarged bespoke relic/status icon on the left, hand-inked divider, and lightweight click-anywhere dismiss without blacking out the battlefield).

- [ ] **9. Deck & Pile Modals (`DeckModal`, `PileModal`) — Double-Boxed Web Dialog**
  - **Where:** `src/ui/screens/OverlayScreens.tsx` (`DeckModal`, `PileModal`), `src/ui/styles.css` (`.modal-box`, `.panel-scroll`)
  - **Why it feels like officeware:** `.modal-box` wraps a nested `.panel-scroll` (`border-radius: 8px; border: 1px solid`) — a classic container-inside-a-container web modal, with plain muted text `"No cards in this pile."` for empty states.
  - **Game-like replacement:** Open a **full-stage Tabletop Grimoire Spread** where cards rest directly on a dimmed dark-wood/velvet backdrop (no nested rounded box), topped by an engraved parchment banner ribbon showing pile emblem + count and a wax-sealed return clasp.

- [ ] **10. Combat Keyword Callout Stack**
  - **Where:** `src/ui/screens/CombatScreen.tsx` (`keyword-callout-stack`), `src/ui/styles.css` (`.keyword-callout-stack`, `.keyword-callout-chip`)
  - **Why it feels like officeware:** Dark toast-style notification chips (`border-left: 3px solid`) stacked in the top-left corner with raw OS emojis (`💨`, `📌`, `👻`) — looks like VS Code or Slack alert banners.
  - **Game-like replacement:** Render compact **aged-vellum glossary slips** anchored beside the focused/hovered card (StS style) using custom hand-inked SVG keyword sigils, warm ink-and-gold filigree borders, and subtle paper-curl shadows.

- [ ] **11. World Map Node Inspection Popover**
  - **Where:** `src/ui/screens/WorldMapScreen.tsx` (`map-node-popover`, `map-drop-chip`), `src/ui/styles.css` (`.map-node-popover`, `.map-drop-chip`)
  - **Why it feels like officeware:** Fixed top-right dark chamfered inspector box (`width: 244px`) with flat translucent left-bordered `.map-drop-chip` tags — feels like a GIS/dashboard properties panel.
  - **Game-like replacement:** Style as a **pinned cartographer's field-journal parchment slip** (warm vellum paper, dark sepia ink, miniature enemy standee preview thumbnail, and wax-sealed loot tags) rather than a dark SaaS inspector card.

- [ ] **12. Bonfire Sub-Views (Level Up Table, Relic List, Forge Tabs & Confirm Modal, Warp Buttons)**
  - **Where:** `src/ui/screens/BonfireScreen.tsx` (`bonfire-stage-panel`, `attr-grid`, `relic-grid`, `tab-btn`, `forgeConfirm`, `warp`), `src/ui/styles.css` (`.bonfire-stage-panel`, `.attr-row`, `.attr-pip`, `.relic-card`, `.soul-gem-pip`, `.tab-btn`)
  - **Why it feels like officeware:**
    - `.bonfire-stage-panel` is another dark chamfered CSS box.
    - **Level Up:** Reads as a 2-column form table with thin `border-bottom` rules, right-aligned `.btn-sm` buttons, and tiny `4×9px` skewed CSS rectangles (`.attr-pip`).
    - **Relics:** Underlined text-row list with plain text links (`✦ Equip`, `Dismantle`) and tiny CSS rotated squares (`.soul-gem-pip`).
    - **Forge:** Plain underlined web tabs (`Reinforce Card` | `Purify Card`), and confirmation reuses `.inspect-card` with a plain unicode `→` and `Cancel` / `Reinforce` buttons.
    - **Warp:** Just a flex-wrap row of identical orange `.btn-primary` buttons.
  - **Game-like replacement:**
    - **Level Up:** Carved stone/brass altar plaques radiating beside the Hero Vessel with ember-lit rune notches and soul-channeling burst VFX.
    - **Relics:** Physical **Equipped Relic Pedestal Sockets** along the top above a velvet-lined satchel grid of illustrated artifacts (click/tap to inspect or slot).
    - **Forge:** Two sculpted diegetic emblems (Anvil Hammer vs. Purifying Censer) instead of web tabs, and a full-stage **Anvil Comparison Altar** (forged golden spark divider between Before/After cards, zero boxy `.inspect-card`).
    - **Warp:** Lit bonfire **miniature parchment travel seals** with flame glow and region emblems instead of a row of orange buttons.

- [ ] **13. Event Screen (`EventScreen`) — Dark-Mode Quiz Card**
  - **Where:** `src/ui/screens/OverlayScreens.tsx` (`EventScreen`), `src/ui/styles.css` (`.event-folio`, `.event-choice-ribbon`)
  - **Why it feels like officeware:** A centered dark chamfered box with a tiny `26px` icon, paragraph text, and stacked `.btn` rectangles — reads like a dark-mode survey/form.
  - **Game-like replacement:** Two-column StS-style **Illustrated Storybook Folio**: atmospheric framed vignette / cardboard shrine standee on the left; illuminated-manuscript parchment narrative on the right with scalloped parchment-ribbon choices featuring color-coded diegetic cost/reward sigils (crimson HP cost, teal soul gain, gold relic).

- [ ] **14. Shop Screen (`ShopScreen`) — Flat CSS Rug, Receipt Relic List & Boxy "SOLD" Stamp**
  - **Where:** `src/ui/screens/OverlayScreens.tsx` (`ShopScreen`), `src/ui/styles.css` (`.shop-rug`, `.shop-relic-item`, `.sold-wax-stamp`, `.sold-wax-stamp-inline`)
  - **Why it feels like officeware:** `.shop-rug` fakes a tapestry with a flat CSS gradient and 3 `inset box-shadow` lines; `.shop-relic-item` is an underlined e-commerce line-item list; `.sold-wax-stamp` is a `border-radius: 4px` red rectangle with a `2px solid` border.
  - **Game-like replacement:** Add the **Hollow Peddler cardboard standee** behind a richly textured woven-tapestry rug with tasseled edges; place relics on small velvet cushions/pedestals with hanging parchment price tags; replace `.sold-wax-stamp` with a scalloped circular SVG/painted crimson wax seal.

- [ ] **15. Reward Screen (`RewardScreen`) — OS Emojis & Plain Form Buttons**
  - **Where:** `src/ui/screens/OverlayScreens.tsx` (`RewardScreen`), `src/ui/styles.css` (`.spoils-loot-row`, `.spoils-relic-medallion`, `.spoils-skip-confirm`)
  - **Why it feels like officeware:** Uses raw OS emojis (`🩸`, `🔓`, `✓`) in the loot strip and plain `.btn` buttons (`Skip Card`, `Proceed →`, inline `Stay / Leave` confirm).
  - **Game-like replacement:** Present spoils over an open illustrated treasure banner with custom SVG emblems (`BloodDropIcon`, `SoulFlameIcon`, ornate key), a glowing pedestal for the relic drop (animating up into the HUD on claim), and a sculpted banner CTA.

---

## P2: Polish & Micro-Details

- [ ] **16. Repetitive Global `.btn` CSS Polygon System**
  - **Where:** `src/ui/styles.css` (`.btn`, `.btn-primary`, `.btn-crimson`, `.btn-sm`)
  - **Why it feels like officeware:** Every button across the entire game shares the exact same 6-point CSS `clip-path` flat gradient polygon, reading like a single CSS button component kit.
  - **Game-like replacement:** Create 3 bespoke **SVG-framed / 9-slice tactile game button styles** (forged ember-brass primary, crimson blood-seal danger, and weathered parchment secondary) with corner rivets, brushed grain, and inner filigree.

- [ ] **17. Class Select (`ClassSelectScreen`) — Web-Tab Underline & Spacer Div**
  - **Where:** `src/ui/screens/ClassSelectScreen.tsx` (`vessel-pick-btn`, `class-embark-btn`), `src/ui/styles.css` (`.vessel-pick-btn`, `.class-select-top`)
  - **Why it feels like officeware:** Active vessel selection uses a plain `border-bottom: 2px solid` web-tab underline; top bar uses a plain text `← Back` button and a `style={{ width: 64 }}` spacer div.
  - **Game-like replacement:** Replace the underline on `.vessel-pick-btn` with a glowing brass/ember pedestal ring beneath the selected hero standee thumbnail; add an ornate inked divider beneath `CHOOSE YOUR VESSEL`; upgrade `Embark` to a grand wax-sealed banner CTA.

- [ ] **18. Title Screen (`TitleScreen`) — Out-of-Place OTA Button & Flat 3-Path Crest**
  - **Where:** `src/ui/screens/TitleScreen.tsx` (`title-crest-svg`, `btn-sm btn-primary` OTA button)
  - **Why it feels like officeware:** When an OTA update is ready, a generic `.btn.btn-sm.btn-primary` box appears directly below the atmospheric sword-pointer menu; the top `title-crest-svg` is a flat 3-path geometric flame.
  - **Game-like replacement:** Tuck the OTA notification into the bottom-left corner as a subtle glowing ember-wax seal ribbon (mirroring `.title-version-corner`), and replace `title-crest-svg` with a richly shaded hand-painted bonfire-sword emblem.

- [ ] **19. Death & Victory Screens — Raw Emoji & Plain Text Summary**
  - **Where:** `src/ui/screens/OverlayScreens.tsx` (`DeathScreen`, `VictoryScreen`)
  - **Why it feels like officeware:** Death screen uses a raw `🩸` emoji; Victory screen prints a plain dot-separated text line (`Lv.X · Y Battles Won · ✦ Z Souls`) above standard `.btn` polygons.
  - **Game-like replacement:** Swap `🩸` for `BloodDropIcon`; display Victory stats as engraved brass/gold achievement medallions (`SkullIcon`, `SoulFlameIcon`, `CrownIcon`); style the action triggers like `TitleScreen`'s etched `.title-menu-item` sword-pointer banners.

- [ ] **20. Pill Toast Banner, Cross-Browser Scrollbars & Dead Legacy Officeware CSS**
  - **Where:** `src/ui/styles.css` (`.toast-banner`, `::-webkit-scrollbar`, `.dev-debug-hud`, plus unused legacy `.energy-orb`, `.incoming-pill`, `.bonfire-rest-actions`, `.bonfire-drawer`, `.map-travel-strip`, `.atlas-nav-bar`, `.relic-merge-bar-track`, old v2.1 `.game-card` rules)
  - **Why it feels like officeware:** `.toast-banner` is a SaaS `border-radius: 999px` pill; Firefox/standard browsers fall back to default OS gray scrollbars (no `scrollbar-color` / `scrollbar-width`); ~350+ lines of dead boxy CSS remain in `styles.css` risking regressions.
  - **Game-like replacement:** Restyle `.toast-banner` as a tapered parchment-and-gold-diamond whisper ribbon; add standard `scrollbar-color` / `scrollbar-width: thin` alongside `-webkit-scrollbar`; prune all dead legacy officeware CSS classes.

- [ ] **21. Basic Geometric Vector Primitives in Combat VFX**
  - **Where:** `src/ui/components/CombatVfxOverlay.tsx` (`AttackVfxSvg`, `ShieldEmblemSvg`)
  - **Why it feels like officeware:** Several VFX use raw geometric primitives (`oath` = `<rect rx="8">` + 2 straight `<line>`s; `venom` = 5 plain `<circle>`s + dashed ring; `pierce` = 3 straight `<line>`s + triangle), looking like PowerPoint/Figma shapes.
  - **Game-like replacement:** Upgrade to tapered calligraphic brush-strokes, ragged ink splatters, layered paper-cutout impact bursts, and ember/shard particles.

- [ ] **22. Compact-Hand Card Text Scrolling & Title Ellipsis (`CardView`)**
  - **Where:** `src/ui/components/CardView.tsx`, `src/ui/styles.css` (`.illus-title`, `.illus-desc` at `@media (max-height: 500px)`)
  - **Why it feels like officeware:** On compact/mobile landscape heights, `.illus-desc` shrinks to `8.4px` with `overflow-y: auto` (a scrollable text box inside a playing card!) and `.illus-title` truncates with `...` ellipsis like a table cell.
  - **Game-like replacement:** Add a clean hover / press-and-hold **Card Zoom Preview** so players never scroll tiny text inside a card, and auto-scale slightly longer titles instead of `...` truncation.
