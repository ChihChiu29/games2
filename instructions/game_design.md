# Game Design & UX Principles (`game_design.md`)

High-level, game-agnostic design standards for building and auditing games in this repository. Use alongside [`self_loop.md`](self_loop.md) during development and **"Let the director speak"** audits.

---

## Do's

- **Do craft a game, not an app:** Keep typography, shapes, iconography, and motion cohesive with the game's world rather than borrowing generic web/office UI patterns.
- **Do make every element earn its space:** Put information directly on the world, characters, or interactive objects first; tuck detailed math and rules behind on-demand inspection.
- **Do eliminate mental math:** Drive every preview and UI number from the exact same calculation as execution, show Before → After outcomes, and confirm every state change visibly.
- **Do protect visual hierarchy:** Keep primary player controls and active interactions strictly on top of world elements, VFX, and notifications, with deliberate, consistent layout anchoring.
- **Do verify collision-free UI across interactive states:** Audit for overlapping, clipped, or obscured UI elements—especially when panels, tooltips, cards, or indicators move, expand, drag, hover, or reflow during interaction and across screen sizes.
- **Do pace actions for readability:** Tell a clear *Telegraph → Action → Impact* story—keep player input snappy and responsive, serialize complex AI/enemy beats so nothing blurs together, and offer a speed toggle.
- **Do keep mechanics honest and deterministic:** Ensure descriptions match actual behavior 1:1, with a documented, predictable execution order for every interaction.
- **Do build data-driven systems:** Compose content from reusable primitives and hooks so scaling up content never requires rewriting the engine or UI.
- **Do audit card art and typography 1:1:** For every card, verify (1) artwork accurately depicts the card's description and class theme, (2) no two distinct cards share duplicated art, and (3) title, type/tag labels, and descriptions sit cleanly inside their painted frame regions with zero overlap or silent clipping.

## Don'ts

- **Don't use "officeware" UI:** Avoid plain generic boxes, system UI fonts, raw OS emojis, default progress bars, or SaaS-style tags and dialogs; prefer images, illustrations, and iconography over text—the fewer words, the better.
- **Don't clutter the screen:** Never add another bar, badge, pill, or modal if the information can be communicated through silhouettes, icons, or existing surfaces.
- **Don't show stale numbers or mutate silently:** Never display raw base values when modifiers are active, and never change player state without clear visual/audio feedback.
- **Don't let presentation or movement block play:** Never allow animations, enemies, banners, tooltips, or moving/expanding UI elements to overlap interactive controls or shift the layout unexpectedly.
- **Don't guess layout or fake behavior:** Avoid viewport guesswork for scene placement, and never ship placeholder/faked mechanics that diverge from their stated rules.
