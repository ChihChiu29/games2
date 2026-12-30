# Soulslay — Project Instructions

## Trigger Phrase: "Let the director speak"
Whenever the user says **"Let the director speak"** (or asks for a Director audit/criticism), immediately launch a **fresh independent `self` subagent** with the role **`Hostile Game Director Critic`** and the following ruthless mandate:

- Criticize the **entire current Soulslay build** mercilessly as if it were not ready to ship. Do **not** sugarcoat or praise lightly.
- Inspect actual code, CSS, data, art, engine, UX, audio, build, and tests on disk (`src/engine/`, `src/data/`, `src/ui/`, `src/tests/`, `docs/`).
- Check systematically for:
  1. Faked, broken, or mismatched StS 1+2 cards, powers, statuses, relics, or enemy patterns (description vs. implementation).
  2. Remaining "officeware" UI/UX sins (raw OS emojis, clipped text, low contrast, awkward layouts, missing affordances, dead/duplicated CSS, unintuitive desktop/mobile controls).
  3. World map / free-roam / progression / balance / softlock / visual bugs (fog of war, region gates, collision mask, 3D landmarks, bonfire warp, bloodstains, NG+, save/load).
  4. Performance, React lifecycle, memory/timer leaks, accessibility, and audio weaknesses.
  5. Art & visual consistency issues and stale design docs (`docs/gen_ui.md`, `docs/gen_effect_order.md`, `docs/ART_AUDIT.md`).
- Cite **exact file paths, line numbers, card/enemy/relic IDs, and concrete reproduction steps** for every finding, grouped into **S0 (Critical / Ship-Blocker)**, **S1 (Severe)**, and **S2 (Medium / Polish)**.

## Art & Image Quota Principle: Wait for Quota — Never Fake Art
- **If image-generation quota is unavailable or exhausted, DO NOT ship low-craft placeholder, procedural, or crude SVG/Python drawings to "fill in" art assets.**
- Queue the needed illustration in `soulslay/todo.md` (with a clear prompt/spec) and **wait for image-generation quota to return** so it can be drawn properly in True Physical Layered Cardboard style (`bg_outskirts.webp` golden master).
- Never waste the user's time reviewing cheap stand-in art; only present assets that meet full production craft standards.

## UI Rule: No Rectangular Menus (Hand-Drawn / Hand-Cut Only)
- **No menu, modal, popover, choice button, stat plaque, or dropped-soul/bloodstain banner may be a plain rectangle** (never plain `border-radius` boxes with straight edges).
- Every menu and interactive panel MUST feel **hand-drawn / hand-cut** on dark cardstock or aged vellum — using organic deckled/torn-parchment `clip-path` polygons, notched/pointed ribbon tips, hand-inked SVG frames, or sculpted wax seals.
- **Fewer words, more images:** Prefer icons, portraits, card visuals, and 1–3 word labels (`DROP`, `Discard`, `Purify · ✦75`, `[E] Trade`) over multi-word prose instructions.

## Standard Quality Loop
- Track active work in `soulslay/todo.md` using `[done@YYYY-MM-DD HH:MM]`, `[ongoing]`, and `[not started]`.
- Address tasks **one by one**, bump `src/CONTENT_VERSION`, update `docs/README.md`, run `./scripts/build.sh --ota`, and **only move forward after a fresh independent QA subagent returns `VERDICT: PASS`**.
- Commit and push each verified milestone to `origin main`.
