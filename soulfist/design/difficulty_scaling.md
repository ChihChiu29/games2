# SOUL FIST — Difficulty Scaling & 20+ Area Progression Balance (`design/difficulty_scaling.md`)

> **Core Problem:** Soul Fist allows **unlimited Soul attribute leveling** + **unlimited linear skill upgrades (`Lv.1 → ∞`)** + **Diablo-style Relic farming** across **20+ themed Areas**. How do we let grinders feel gloriously overpowered when revisiting earlier areas, while keeping new Areas, Elites, and Bosses genuinely exciting, readable, and fair?

---

## 1. Recommended Map Length & Pacing (Per Area)
- **Target Area Length:** **`~2,800–3,600px` (`9–11.5` screens)** across **5–6 distinct TMNT/SOR4 segments** (`~3.5–5 minutes` per clear).
  - Too short (`<5 screens`): feels like an arena wave room, not an adventure.
  - Too long (`>16 screens`): drags on death runs and makes a 20+ Area campaign exhausting.
- **Bonfire Cadence:** **2 Bonfires per Area** — `Entry Bonfire` (Segment 1) + `Mid-Stage Bonfire` (right before the Skybridge/Elite & Boss push), plus a one-time `Sanctum Heal Lantern` at the Boss gate.

---

## 2. Four-Layer Difficulty Scaling Model (`Area 1 → Area 20+`)

### Layer A — Smooth Exponential Area Stat Curve
Every Area `A` (`1..20+`) scales baseline enemy stats and Soul payouts cleanly:
- **Enemy HP:** `BaseHP × 1.26^(A - 1)`
- **Enemy ATK:** `BaseATK × 1.16^(A - 1)` *(grows slower than HP so fights reward combos instead of turning into 1-shot cheese)*
- **Enemy Poise:** `BasePoise × 1.10^(A - 1)` *(keeps high-level Poise Breaks snappy & earned)*
- **Soul Drop Yield:** `BaseSouls × 1.32^(A - 1)` *(progressing forward ALWAYS pays dramatically more Souls than farming Area 1)*

| Area | Enemy HP Mult | Enemy ATK Mult | Enemy Poise Mult | Soul Yield Mult | Expected Player Power |
|---:|---:|---:|---:|---:|---|
| **Area 1** | `1.00×` | `1.00×` | `1.00×` | `1.00×` | `Lv.1–4`, Skills `Lv.1–2` |
| **Area 5** | `2.52×` | `1.81×` | `1.46×` | `3.04×` | `Lv.14–18`, Skills `Lv.4–6` |
| **Area 10** | `8.00×` | `3.80×` | `2.36×` | `12.1×` | `Lv.30–38`, Skills `Lv.8–12` |
| **Area 15** | `25.4×` | `7.99×` | `3.80×` | `48.7×` | `Lv.50–65`, Skills `Lv.14–20` |
| **Area 20** | `80.6×` | `16.8×` | `6.12×` | `195×` | `Lv.75–95+`, Skills `Lv.22+` |

### Layer B — Mechanical Escalation (Smarter Fights, Not Just Sponges)
Numbers alone get boring. Every 4 Areas introduces a real tactical escalation:
1. **Areas 1–4 (Fundamentals):** 2–3 mobs per wave, single-hazard segments (pitfall OR crane), 1 Elite + 2-phase Boss.
2. **Areas 5–8 (Synergy Waves):** Mixed-counter squads (`Bulwark` frontliner shielding `Shinobi` dive-kickers or ranged casters), dual hazards (sloped stairs + falling debris).
3. **Areas 9–12 (Apex Elites):** Elites gain **combo follow-ups** in Phase 2 (e.g., Oni Bull Charge → instant Seismic Slam telegraph) and shorter neutral gaps between telegraphed patterns.
4. **Areas 13–16 (Tag-Team & Hazard Arenas):** Boss arenas add telegraphed environmental hazards (moving train tunnels, rising lava vents, collapsing floor panels).
5. **Areas 17–20+ (Mastery Gauntlets):** Dual-Elite ambush locks, 3-phase Area Bosses (`66%` & `33%` Phase Gates), and high-tier Mythic Diablo Relics.

### Layer C — Soulslike Stat Soft-Caps vs. Unlimited Wild Skill Scaling
How we keep **unlimited grinding** fun without breaking the game:
- **Base Attributes (`VIT`, `STR`, `AGI`, `CHI`) use Soulslike Soft-Caps:**
  - `1–20`: Full gain (`100%`)
  - `21–40`: Moderate gain (`60%`)
  - `41–60`: Tapered gain (`30%`)
  - `61+`: Prestige gain (`12%` — never hits a hard wall, always lets you push further!)
- **Unlimited Skill Levels (`Lv.1 → ∞`) Scale Their Wild Signature Axis:**
  - Damage grows gently (`+8%` per level), while the skill's **signature feel** (SHION's Iai slash length, KURO's Oni Blaze pillar width & burn trails, KAI's Hadou size/pierce) keeps expanding — so grinding makes your build feel *visually and tactically wild*!

### Layer D — Anti-Cheese Elite & Boss Fairness Floor (Already Wired in `v0.87`)
Even if a player grinds a skill to `Lv.50`:
1. **Mob Power Fantasy Preserved:** You CAN nuke entire screens of normal mobs with your massive `Lv.50` Iai Slash — grinding feels awesome!
2. **Elites & Bosses Stay Respectful:**
   - **Phase-Gate Burst Cap (`50%` HP, or `66%`/`33%` in late Areas):** Clamps burst damage at phase lines, refreshes Poise, and triggers a telegraphed Armored Push-Roar.
   - **Level-Resilient `% Max HP` Threat Floor (`26–32%` Max HP):** Ignoring a telegraphed Boss slam always hurts, regardless of `VIT`.
   - **True Super-Armor + Poise Break Loop:** High-level skills break Boss Poise faster (rewarding your grind!) without turning the Boss into a 0-frame stunlock dummy.

---

## 3. Optional Endgame Scaling ("Ashen Bell" / NG+ Intensity)
- Players who beat Area 20 (or want higher Diablo Relic drop rarity early) can ring the **Ashen Bell** at any Bonfire (`Intensity +1, +2, ...`):
  - Multiplies enemy HP/ATK/Poise by `+35% / +20% / +15%` per tier, increases Soul drops by `+50%`, and boosts Rare/Mythic Relic drop weights.
