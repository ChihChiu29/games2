# Cato & Fatty — Development Roadmap (`docs/todo.md`)

## Completed Foundations
- [x] Style #1 Tactile Papercraft / Split-Pin Toybox art pipeline (`PaperKit` + `PAPER_PALETTE`)
- [x] Official branding (`Cato & Fatty`), adaptive Android icon, start-screen Cato & sleeping Fatty duo, Settings dialog
- [x] Global `3, 2, 1` circular prep countdown + queued phone movement
- [x] Per-game `getDifficulty(level)` escalation + Level Up banner + mandatory "on success" animations
- [x] Unified reusable Illustrated Cartoon-Book Reader (`StoryBookOverlay`) + Chapter 1: *Drowsy Afternoon* intro
- [x] **Microgame #1:** `Don't Wake Fatty!` *(Twist — Matter.js sliding Fatty seesaw, Tiers 1–3)*
- [x] **Microgame #2:** `Crack It!` *(Twist — Fatty back-view safe dial, multi-lock Tiers 1–3, side-view snack reveal)*

---

## Polish Tweaks (Completed in `v0.2.0`)
- [x] Maximize `StoryBookOverlay` layout so the illustrated manga occupies most of the portrait screen (eliminate wasted margins)
- [x] Fix `ch1_p1.jpg` so Cato matches our exact Style #1 papercraft model (jeans, consistent proportions with `cato_happy.png` & `ch1_p3.jpg`)
- [x] Simplify Android launcher icon to a clean, bold, unmistakable **Fatty sketch** (minimal detail, high readability at small sizes)

---

## Shared Gesture & Input Expansion (Completed in `v0.2.0`)
- [x] Extend shared `GestureInput` owner (`src/core/gesture_input.js`) to support multi-tactile touch gestures cleanly across all microgames:
  - **Tap** (with hit-test & ripple feedback)
  - **Slice / Swipe** (with cut-paper slash trail & segment-intersection helper)
  - **Pinch / Squeeze** (2-finger pinch distance delta, native multi-touch on Android `activePointers: 3`)
  - **Twist / Tilt / Flick** (existing gyro/accel owner)

---

## Chapter 1: Drowsy Afternoon — Microgame Roster (Completed in `v0.2.0`)
All microgames follow local design rules: immediate action, randomized setup, 3 difficulty tiers via `getDifficulty(level)`, celebratory "on success" animation, and strict Style #1 papercraft consistency.

### Tap / Slice / Pinch Microgames
- [x] **`SLICE CAKE!`** *(Slice)* — Swipe straight along a dotted cut-line to slice an afternoon cake into equal halves (T2: angled cut, T3: 2 cuts into quarters). *Win:* slices pop apart with sparkles.
- [x] **`SNIP YARN!`** *(Slice)* — Fatty is tangled in dangling yarn pulling a potted plant off the shelf; slash the taut coral/mustard strings (T2–3: avoid teal vine decoys). *Win:* yarn curls away, Fatty purrs with heart.
- [x] **`SQUISH BUBBLE!`** *(Pinch)* — Fatty blew giant milk/soap bubbles; pinch two fingers together to pop them before time runs out (T2: 2 bubbles, T3: 3 brisk drifting bubbles). *Win:* confetti pop + happy Cato.
- [x] **`BOOP SNOOT!`** *(Tap)* — Fatty's head pops out of random cardboard boxes on the floor; tap his nose before he hides (T2–3: decoy yarn balls & multiple quick pops). *Win:* happy bounce + floating heart.
- [x] **`SWAT FLY!`** *(Tap)* — Buzzing paper flies circle Fatty's snack plate; tap to swat them mid-flight (T2: 2 flies, T3: 3 brisk flies). *Win:* flies spin out, snack saved.

### Twist / Tilt Microgames
- [x] **`POUR TEA!`** *(Twist)* — Tilt Cato's paper kettle to fill a teacup into the green zone without overflowing (T2–3: narrower zone / faster pour). *Win:* cozy steam hearts curl up.
- [x] **`CATCH SUN!`** *(Twist)* — Rotate a potted paper sunflower to track a moving window sunbeam until it blooms (T2–3: faster sunbeam / tighter cone). *Win:* sunflower blooms + sparkle.
- [x] **`SHAKE OFF!`** *(Twist / Flick)* — Rapidly wiggle the phone to shake sticky paper lint/yarn fuzz off Cato's hoodie before time runs out (T2–3: more fuzz tufts). *Win:* hoodie gleams sparkly-clean.

### Chapter 1 Boss
- [x] **`BOSS: PANCAKE TOWER!`** *(Twist + Tap)* — 15–17s multi-phase finale (Round 10, restores +1 heart): tilt the skillet to catch falling paper pancakes, then tap to flip the stack cleanly onto Fatty's plate with a butter pat on top.

---

## Next Milestones (Post-Chapter 1 Roster)
- [ ] Chapter Play (structured progression culminating in Boss) vs. Survival Mode (endless score-chasing)
- [ ] Shareable Cardboard Scorecard / Postcard (~10–12 selectable papercraft avatars, optional ink-stamped name, Play Store QR code, Android native Share + Save to Gallery)
- [ ] Additional Chapters & DLC Packs
