# SOUL FIST — Skill System, Motion Design & Generation Guide (`skill_design.md`)

> **Target Engine:** `soulfist` (C99, 320×200 @ 60 FPS, **256-color NES-era palette banks** via `THEME_16C_DEMO`, `J` `R1` Light / `K` `R2` Heavy / `I` `L2` Weapon Art (`45–65 Chi`) + `L` Jump, 6 arcade-motion slots for permanent Motion Skills (`18–35 Chi`), slow Chi regen `1 Chi / 18–24f`).
> **Goal:** Define the rules and constraints for designing **Permanent Hero Motion Skills** so every skill complements weapons and `I` Weapon Arts, obeys *Double Dragon* combat pacing, works seamlessly while armed via [`design/poses.md`](../design/poses.md), and never pads the roster with duplicates. Concrete skill specs live in [`design/skills.md`](../design/skills.md).

---

## 1. Core Design Pillars

1. **Zero-Duplicate Rule (Non-Negotiable):**
   - Quality over quantity. Every skill MUST own a unique **tactical job**, **spatial trajectory**, **hitbox geometry**, and **visual silhouette**.
   - **If two skills feel similar in play, remove one of them** or radically redesign one into an unfilled tactical niche. Never ship stat-tweaked clones.
2. **Option A Coexistence — Permanent Utility vs. Temporary `I` Weapon Arts:**
   - Basic `J` (`R1`) / `K` (`R2`) strings carry the zero-Chi *Double Dragon* rhythm; `I` (`L2` Weapon Arts, `45–65 Chi`) belong to temporary breakable weapons ([`design/weapons.md`](../design/weapons.md)) for high-damage bursts.
   - Motion Skills (`18–35 Chi`) are **permanent hero martial arts** that solve tactical gaps (reposition, projectile defense, anti-air, spacing retreat, guard-crushing, crowd escape) at lower damage/poise than L2 Arts—and remain available even when a weapon breaks.
3. **Ultra-Rare Drop Prestige (`2% / 8% / 25%`):**
   - Skill scrolls drop rarely (`2%` normal, `8%` elite, `25%` boss) from enemies who use that style.
   - Because earning a skill is a genuine event, every skill MUST deliver immediate visual spectacle, unmistakable audio, and a clear gameplay upgrade the first time the player fires it.
4. **Enemy-to-Player Consistency:**
   - Whenever possible, a skill dropped by an enemy archetype should visually echo that enemy's signature move (e.g., Charger → `SK_IRON_BLITZ`, Jumper → `SK_METEOR_DROP` / `SK_HURRICANE_UP`, Guard → `SK_DRAGON_UPPER`).
5. **Bold Player-Facing Verbs — No Timid Numbers (v0.77 Principle):**
   - Always test skills from the **player's chair**: *"Why would I press this instead of mashing `J` or another skill?"*
   - Never ship timid `30–40px` lunges/slides/teleports on a `320px` screen where every move feels like "step forward and poke."
   - Push each skill's verb to an unmistakable extreme: **`100–150px` blinks** with Backstab payoff, **unblockable `95px` command grabs**, **`115px` pass-through sweeps**, **full-screen (`300px`) OTG waves**, **`2.5×` fireball reflection**, **symmetric full-street (`dy <= 48`) 360° quakes**, **Chi-positive cancel flurries**, and **true air-cancel chains** (`Launcher → Air Magnet Blender → Supersonic Crater Dive`).

---

## 2. Input Ergonomics & Motion-Slot Coherence

*SOUL FIST* has **no quick-use hotkey**. All 6 equipped skills trigger via classic arcade directional motions + `J` (Punch) or `K` (Kick), buffered through `input_buf.c` (`28f` history, `18f` double-tap gap, `12f` button window).

| Slot | Motion | Branch | Required Physical Trajectory |
|---|---|---|---|
| `SLOT_P_FWD` | `→→ + J` / `←← + J` | Punch | Horizontal forward rush, drill, or phase-dash |
| `SLOT_P_UP` | `↓↑ + J` | Punch | Vertical rising strike, anti-air, or leap-and-slam |
| `SLOT_P_CHI` | `↓→ + J` / `↓← + J` | Punch | Forward projectile or mid-range energy burst |
| `SLOT_K_FWD` | `→→ + K` / `←← + K` | Kick | Horizontal dash-kick or low-profile slide |
| `SLOT_K_UP` | `↓↑ + K` | Kick | Rising anti-air kick or leaping overhead axe |
| `SLOT_K_GND` | `↓→ + K` / `↓← + K` | Kick | Ground shockwave or 360° crowd-clearing sweep |

### Motion Rules
- **Gesture-to-Physics Coherence:** The motion MUST match what the character's body does. Never bind a stationary 360° burst to `→→`, and never bind a horizontal dash to `↓↑`.
- **Combo-Cancel Entry:** Skills can cancel out of `ST_IDLE`, `ST_WALK`, and the hit-confirm `cancel_at` window of `R1`/`R2`, letting players chain *Weapon Opener → Skill Finisher* fluidly; skills themselves cannot cancel into other skills.
- **No Accidental Triggering:** `→→` requires two distinct taps (not holding forward); `↓→` requires a clean down-to-forward transition so normal walking + punching never misfires a skill.

---

## 3. Tactical Role Taxonomy & Overlap Audit

Before creating a new skill, assign it to **one primary tactical role** not already owned by another skill in the same branch:

1. **Armored Shoulder Check / Shove** — powers through light pokes to shove an attacker back (`SK_IRON_BLITZ`).
2. **Phase-Through Reposition / Cross-Up** — passes *through* enemies and projectiles to break encirclement (`SK_SHADOW_DASH`).
3. **Anti-Air / Juggle Launcher** — snipes airborne foes or pops grounded enemies for a 1-hit air juggle (`SK_DRAGON_UPPER`).
4. **Steep Vertical Stomp-Drop** — vertical evasion over ground sweeps followed by a straight-down stomp AoE (`SK_METEOR_DROP`).
5. **Lane-Piercing Projectile** — safe mid/long-range poke and thrower counter (`SK_CHI_WAVE`).
6. **Projectile-Destroying Shock Cone** — mid-range Chi fan that deletes incoming enemy projectiles and pushes crowds back (`SK_SHATTER_PALM`).
7. **Low-Profile Slide / Trip** — ducks under high projectiles/swings (`evade_high = 1`) and trips foes (`SK_GALE_SLIDE`).
8. **Hit-Confirm Spacing Back-Vault** — springboard kick that vaults the hero backward into safe mid-range (`SK_VAULT_KICK`).
9. **Guard & Poise Breaker** — massive poise damage (`72`) to crack `AI_GUARD`, Elites, and Bosses (`SK_CRESCENT_AXE`).
10. **Steerable 360° Aerial Shredder** — clears surrounding jumpers and front/back pressure vertically (`SK_HURRICANE_UP`).
11. **360° Get-Off-Me Crowd Clear** — instant radial knockdown when flanked on both sides (`SK_LOTUS_SWEEP`).
12. **Stationary Seismic Launch Ring** — delayed ground-only pop-up ring around the hero (`SK_EARTH_STOMP`).

### Overlap Audit Status (Resolved in [`design/skills.md`](../design/skills.md))
Applying the **Zero-Duplicate Rule** across both Motion Skills and the 16 `L2` Weapon Arts resolved all legacy overlaps:
- `SK_TORNADO_KICK` (duplicated `SK_IRON_BLITZ`) → **cut**, replaced by `SK_VAULT_KICK` (hit-confirm backward spacing vault).
- `SK_PALM_BLAST` (duplicated `SK_LOTUS_SWEEP`) → **reworked** into `SK_SHATTER_PALM` (mid-range projectile-destroying Chi shock-cone).
- `SK_METEOR_FIST` → **reworked** into `SK_METEOR_DROP` (steep vertical stomp-drop, distinct from forward leaping L2 craters).
- `SK_EARTH_STOMP` → **reworked** into a stationary seismic pop-up launch ring (leaving twin `±120px` fissures to `WPN_HAMMER` `Earthshaker`).

---

## 4. Frame Anatomy, Chi Economy & Risk/Reward

### 4.1 Four-Phase Skill Anatomy
Every skill MUST follow a readable arcade frame structure (never instant teleporting damage with zero telegraph or zero recovery):

1. **Ignition / Startup (`2–9f`):** 2-frame `SH_PALE`/`SH_INK` chi flash + audio cue (`SFX_SKILL`) + distinct windup silhouette.
2. **Active Window (`3–14f`, or `1f` projectile spawn):** Sweeping hitbox with per-tick `swing_hit_mask` (prevents accidental double-hits on the same frame). Multi-hit skills apply **tiny pull-in/hold pushback (`vx = 0.25f`)** on early ticks and **knockdown/launch ONLY on the final tick** so enemies never fall out mid-move.
3. **Impact Feel (*Double Dragon* 手感):** Chunky hitstop (`3–7f`), screen shake (`2–7`), victim vibration + inverse silhouette flash, and full compliance with enemy `ResistTier` and the `juggle_count < 2` cap.
4. **Recovery (`6–14f`, or `4f` hit-confirm on `SK_VAULT_KICK`):** Punishable on whiff so skills reward timing rather than mindless mashing.

### 4.2 Tiered Chi Cost (`18–35 Chi` — Strictly Below `I` Weapon Arts)
Scale Chi cost to the skill's tactical power and safety so Motion Skills stay strictly cheaper than `I` (`L2`) Weapon Arts (`45–65 Chi`):
- **Light Tactical (`18–24 Chi`):** Low slide, piercing wave, reposition dash, back-vault, projectile-clearing shock cone (`SK_GALE_SLIDE`, `SK_CHI_WAVE`, `SK_SHADOW_DASH`, `SK_VAULT_KICK`, `SK_SHATTER_PALM`).
- **Standard Signature (`26–30 Chi`):** Anti-air launcher, armored shoulder check, heavy guard-breaker, 360° low sweep (`SK_DRAGON_UPPER`, `SK_IRON_BLITZ`, `SK_CRESCENT_AXE`, `SK_LOTUS_SWEEP`).
- **High-Impact / Crowd Control (`32–35 Chi`):** Steerable aerial shredder, vertical stomp-drop, seismic pop-up ring (`SK_HURRICANE_UP`, `SK_METEOR_DROP`, `SK_EARTH_STOMP`).

### 4.3 Invulnerability, High-Evasion & Hyper-Armor Budget
Never grant full-duration invulnerability on high-damage skills — that turns skills into "press to win" buttons:
- **True Invuln (`4–8f`):** Reserved for evasion/reposition (`SK_SHADOW_DASH` `8f`, hit-conditional `SK_VAULT_KICK` `6f`), crowd escape (`SK_LOTUS_SWEEP` `6f`), and anti-air startups (`SK_DRAGON_UPPER` `7f`, `SK_HURRICANE_UP` `5f`, `SK_METEOR_DROP` `4f` rise).
- **High-Attack Evasion (`evade_high = 1`, `0f` true invuln):** Reserved for low slides (`SK_GALE_SLIDE`) — ducks projectiles, `ST_PUNCH1`, and `ST_CHARGE`, while remaining vulnerable to `ST_SLAM` and ground shockwaves.
- **Hyper-Armor (No Flinch, 50% Chip Damage):** Reserved for bruiser commits (`SK_IRON_BLITZ`, `SK_METEOR_DROP` descent, `SK_CRESCENT_AXE`, `SK_EARTH_STOMP`) so the player still pays a health tax if they recklessly armor through a boss slam.
- **Zero Invuln on Zoners/Cones:** `SK_CHI_WAVE` and `SK_SHATTER_PALM` have `0f` invuln and `0f` armor — positioning matters.

---

## 5. Visuals, Weapon Coexistence & Modifiers

### 5.1 Canonical Pose & Armed Carry Rule (Mandatory — See [`design/poses.md`](../design/poses.md))
Skills execute while the player may be holding **any** of the 16 weapons (`WPN_ODACHI`, `WPN_HAMMER`, `WPN_SHIELD`, `WPN_GOURD`, etc.). **Pose-based weapon hiding (`weapon_visible = 0`) is permanently retired.**
- Every skill MUST compose strictly out of the **14 canonical body poses** (`POSE_IDLE..POSE_RECOVER`) and **4 `WeaponCarryMode`s** (`CARRY_LEAD_SWING`, `CARRY_BACK_TUCK`, `CARRY_TRAIL`, `CARRY_BRACE`) defined in [`design/poses.md`](../design/poses.md).
- Pure kicks, palms, stomps, and spins use `CARRY_BACK_TUCK` (`WPOSE_HOLD` on rear hip/back socket `WZ_BEHIND`) so the weapon stays visibly stowed without occluding the martial-arts silhouette.
- Fast sprints and low slides use `CARRY_TRAIL` (using each weapon's `trail_wpose` so overhead weapons never stick vertically out of a low slide).
- Weapon rendering is skipped **only** when `wclass == WPN_NONE` or `f->wpn_in_flight == 1`.

### 5.2 Visual & Audio Readability (256-Color NES-Era Banks)
- **Distinct Silhouette:** Each skill must have an immediately recognizable pose + VFX signature (afterimage trail for dashes, crescent wave sprite for projectiles, expanding ground dust ring for slams, vertical slash/fist streak for risers).
- **High-Contrast 4-Shade VFX:** All skill VFX must use `SH_INK` outer outline + `SH_PALE` core gleam so they read crisply against every area palette bank (`BG`/`HERO`/`FIRE`).
- **Audio Layering:** Pair the ignition chime (`SFX_SKILL`) with a distinct execution/impact SFX (`SFX_WAVE`, `SFX_HEAVY`, `SFX_KICK`).

### 5.3 Modifier (`ModId`) & Level (`1..3`) Synergy
Every skill should visibly and mechanically honor its rolled modifier (`sk.mod`) and level (`sk.level`):
- `MOD_BLAZING`: Leaves burning ember trail / DoT burst on hit.
- `MOD_THUNDER`: Chains a 2-segment lightning arc to a nearby foe.
- `MOD_VENOM`: Applies poison cloud/droplets along active path.
- `MOD_VAMPIRIC`: Heals small HP on hit with inward dark motes.
- `MOD_HEAVY`: `+25%` poise damage, `+1f` hitstop, heavier shake.
- `MOD_SWIFT`: `-25%` startup & recovery frames (snappier cancel).
- `MOD_GIANT`: `1.35×` hitbox/projectile scale + larger VFX.
- `MOD_CURSED`: `+35%` damage, costs `+8` extra Chi (high risk/reward).
- **Level Scaling (`1..3`):** L1 = `100%`; L2 = `115%` dmg/poise + wider VFX; L3 = `130%` dmg/poise + **`-4 Chi` cost (applied after `MOD_CURSED`, floor `14 Chi`) AND `+2f` cancel advantage on hit** (exact clamping contract & `MOD_SWIFT` `>= 2f` floor in [`design/skills.md` §5](../design/skills.md)).

---

## 6. Data-Driven `SkillDef` & `PoseKey` Architecture

To avoid spec drift, the canonical C99 struct definitions live in one place:
- **`BodyPoseId`, `WeaponCarryMode`, `PoseDef`, `PoseKey`, and `draw_hero_with_weapon()`:** [`design/poses.md` §4 & §8](../design/poses.md)
- **`SkillBehavior`, `SkillDef` (with `PoseKey keys[5]` + `MOD_SWIFT` runtime shift), and all 12 skills:** [`design/skills.md` §1–§4](../design/skills.md)

---

## 7. New Skill Generation Checklist (7-Gate Test)

Before adding any new skill to `soulfist.h` / `data.c` / `data/skills_index.json`, it MUST pass all 7 gates:

1. **Zero-Duplicate Gate:** Can you name a combat situation where this skill is clearly better than every existing Motion Skill AND distinct from every `I` Weapon Art? If not, **do not add it**.
2. **Motion Coherence Gate:** Does its physical movement match its `SkillSlot` motion (`→→`, `↓↑`, or `↓→`)?
3. **Chi & Risk Gate:** Is its Chi cost in `18–35` (below L2 Weapon Arts) and punishable on whiff?
4. **Enemy Reaction Gate:** Does it respect `ResistTier`, `juggle_count < 2`, and combo-preserving early ticks (never unconditionally forcing `ST_STUNNED`)?
5. **Pose & Armed Carry Gate:** Does it compile cleanly to `PoseKey[5]` using only the 14 canonical poses and 4 `WeaponCarryMode`s in [`design/poses.md`](../design/poses.md) (no `weapon_visible = 0` and no custom per-weapon art)?
6. **Visual & Audio Gate:** Does it have a distinct 4-shade-outlined silhouette, VFX trail, and SFX on all 256-color palette banks?
7. **Index & Drop Gate:** Is it wired to an enemy/boss drop table (ultra-rare `2%/8%/25%`) and regenerated into `data/skills_index.json` via `python3 soulfist/scripts/gen_indexes.py`?
