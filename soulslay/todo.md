# Soulslay — User Playtest Polish Work Log (Pre-Round 4 Director)

> **Workflow Rule:** Address all 5 user playtest findings **one by one**, verify each with an **independent QA agent** (`VERDICT: PASS`), commit & push, then summon the **Hostile Game Director (Round 4)**.
> **Status Legend:** `[done@YYYY-MM-DD HH:MM]` · `[ongoing]` · `[not started]`

---

- [done@2026-12-27 13:29] **1. Fix Orb Rectangular Background (`styles.css`)** — Remove legacy `.orb-lightning`/`.orb-frost`/`.orb-dark`/`.orb-plasma` rectangular `background` fills behind transparent hand-painted orb sprites (and keep clean transparent `.orb-crystal` floating orbs).
- [done@2026-12-27 13:33] **2. Upgrade Fog-of-War to Real Billowing Fog & Hide Undiscovered POI Icons (`WorldMapScreen.tsx`)** — Replace flat solid `#19130e` fog rect with layered, atmospheric drifting SVG mist/fog texture, and strictly hide undiscovered locations (enemies, chests, events, shops, boss fog) until `isNodeDiscovered` is true (zero preview icons).
- [done@2026-12-27 13:40] **3. Render Necrobinder's Pet Osty Standee + Class-Specific Card Pools (`CombatScreen.tsx`, `styles.css`, `combat.ts`, `game.ts`, `artMap.ts`)** — Generate bespoke Dark Paper Cardboard Osty companion standee beside the Necrobinder on the battlefield (with live HP & reactions), and filter combat drops, shop cards, and card rewards to the selected character's class pool + colorless cards.
- [done@2026-12-27 13:43] **4. Raise Card Title, Type Plaque & Description Ink Alignment (`styles.css`)** — Adjust `.illus-title`, `.illus-type-label`, and `.illus-desc` vertical positioning so text centers cleanly inside the painted ribbons and parchment scroll across all 4 card frames.
- [done@2026-12-27 13:46] **5. Multi-Location Battle Backgrounds per Area (`artMap.ts`, `CombatScreen.tsx`, `public/art/`)** — Add bespoke Dark Paper Cardboard battle background variants per biome (12 total arenas, 2+ per area), each with measured `groundYPercent`, deterministically assigned per map location (`nodeId`).
- [ongoing] **6. Summon Hostile Game Director (Round 4)** — Run a fresh independent hostile critic audit across the full game after all 5 playtest issues are verified & pushed.
