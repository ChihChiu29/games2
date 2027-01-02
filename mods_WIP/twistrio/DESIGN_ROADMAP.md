# Cato & Fatty (Twistrio) — Design & Chapter Roadmap

Living design guide for chapter themes, gesture progression, boss design, and production order.

---

## 1. Chapter Arc & Gesture Progression

| Chapter | Title & Theme | Visual Mood (Style #1 Papercraft) | Gesture Complexity |
| --- | --- | --- | --- |
| **Ch. 1** | **Drowsy Afternoon** (Cozy Home) | Warm cream, sunlit kraft, teal couch, picnic gingham | **Single-gesture fundamentals** (`Twist`, `Slice`, `Pinch`, `Tap`, `Shake`) |
| **Ch. 2** | **Spooky Sunday Night** (鬼屋 / Haunted House) | Deep indigo/plum cardstock night, mustard lantern glow, teal paper ghosts, creaky attic wood | **2-gesture combos & reflex timing** (e.g. aim/reveal → react, red-light/green-light freeze, rhythm taps) |
| **Ch. 3** | **After the Storm** (Crafting & Repair) | Fresh morning sky, damp timber, terracotta roof tiles, brass hardware, garden workshop | **3-gesture crafting sequences** (e.g. `Drag → Twist → Tap`, measure → cut → glue) |

---

## 2. Boss Microgame Standard

Every chapter boss must feel like a **climactic set-piece**, not a longer normal microgame:
- **Multi-Gesture:** Combine at least 2–3 distinct inputs learned in that chapter (e.g., `Twist` + `Tap` + `Shake`, or `Drag` + `Twist` + `Tap`).
- **Rhythmic Timing & Reflexes:** Clear visual/audio telegraphs with beat-synced or reflex windows (reward crisp timing with juicy combos/haptics, punish panic mashing).
- **Escalating Phases:** 2–3 short phases within a single boss encounter (12–18s total) where tension ramps up cleanly before a big physical papercraft payoff.
- **Simple Game-State Win Conditions:** Still obeys `AGENTS.md` — win/lose checks game-world state (e.g., boss HP depleted, tower height held, ghosts banished), never raw sensor hacks.

---

## 3. Chapter 3 Signature Microgame Blueprint — `Fence Repair!`

- **Theme:** After Sunday night's storm, a backyard garden fence slat is loose and bent.
- **3-Step Multi-Gesture Flow (`Drag → Twist → Tap`):**
  1. **Drag:** Pull a fresh brass nail from the tool pouch into the pre-drilled fence hole (snaps in with a soft magnetic click).
  2. **Twist:** Tilt/twist the phone to straighten the crooked nail upright into the vertical guide zone (visual green snap + ratchet click).
  3. **Tap:** Tap 2–3 times (rhythmic hammer strikes) to drive the nail flush into the wood slat.
- **Difficulty Scaling (`getDifficulty(level)`):**
  - Tier 1 (Lv 1–2): 1 nail, wide straighten angle, 2 hammer taps.
  - Tier 2 (Lv 3–5): 1–2 nails or tighter straighten angle, 3 hammer taps.
  - Tier 3 (Lv 6+): 2 nails with steeper initial bend angles & faster timer.
- **Win Condition:** Simple game-state check — `nailsDriven >= targetNails`.

---

## 4. Production Order

1. **Chapter 2 & Chapter 3 Story Manga (4 panels each, matching `ch1_p1..p4.jpg` Style #1 papercraft comic style)** — generate while image quota is available and lock in the narrative arc.
2. **Finish Chapter 1 Minigame Visual Polish** — work through remaining items in [minigame_status.md](minigame_status.md) + upgrade `Boss: Pancake Tower!` to meet the new Boss Standard.
3. **Implement Chapter 2 (Haunted House) & Chapter 3 (After-Storm Repair, starting with `Fence Repair!`)** microgames + bosses.
