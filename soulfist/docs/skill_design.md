# SOUL FIST — Skill System, Motion Design & Generation Guide (`skill_design.md`)

> **Target Engine:** `soulfist` (C99, 320×200 @ 60 FPS, **256-color NES-era palette banks** via `THEME_16C_DEMO`, 2 attack buttons `J`/`K` + `L` Jump, 6 arcade-motion slots, Chi resource).
> **Goal:** Define the rules, constraints, and data architecture for designing and generating **Skills** so every skill feels like a rare, unmistakable martial-arts milestone that complements weapons, obeys *Double Dragon* combat pacing, and never pads the roster with duplicates.

---

## 1. Core Design Pillars

1. **Zero-Duplicate Rule (Non-Negotiable):**
   - Quality over quantity. Every skill MUST own a unique **tactical job**, **spatial trajectory**, **hitbox geometry**, and **visual silhouette**.
   - **If two skills feel similar in play, remove one of them** or radically redesign one into an unfilled tactical niche. Never ship stat-tweaked clones.
2. **Skills Complement Weapons — Never Replace Them:**
   - Basic `J`/`K` strings and breakable weapons carry the core *Double Dragon* rhythm (zero Chi cost).
   - Skills are **tactical Chi spenders** designed to solve specific combat problems: closing distance, breaking hyper-armor/guards, anti-airing jumpers, escaping encirclement, or extending a combo finisher without burning weapon durability.
3. **Ultra-Rare Drop Prestige (`2% / 8% / 25%`):**
   - Skill scrolls drop rarely (`2%` normal, `8%` elite, `25%` boss) from enemies who use that style.
   - Because earning a skill is a genuine event, every skill MUST deliver immediate visual spectacle, unmistakable audio, and a clear gameplay upgrade the first time the player fires it.
4. **Enemy-to-Player Consistency:**
   - Whenever possible, a skill dropped by an enemy archetype should visually echo that enemy's signature move (e.g., Charger → `SK_IRON_BLITZ`, Jumper → `SK_METEOR_FIST` / `SK_HURRICANE_UP`, Guard → `SK_DRAGON_UPPER`).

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
- **Combo-Cancel Entry:** Skills can cancel out of `ST_IDLE`, `ST_WALK`, and the hit-confirm `cancel_at` window of `P1`/`P2`/`K1`, letting players chain *Weapon Opener → Skill Finisher* fluidly.
- **No Accidental Triggering:** `→→` requires two distinct taps (not holding forward); `↓→` requires a clean down-to-forward transition so normal walking + punching never misfires a skill.

---

## 3. Tactical Role Taxonomy & Overlap Audit

Before creating a new skill, assign it to **one primary tactical role** not already owned by another skill in the same branch:

1. **Armored Gap-Closer / Drill** — pushes through light attacks to close distance (`SK_IRON_BLITZ`).
2. **Phase-Through Reposition / Backstab** — passes *through* enemies and projectiles, flipping behind them to break encirclement (`SK_SHADOW_DASH`).
3. **Anti-Air / Juggle Launcher** — snipes airborne foes or pops grounded enemies for a 1-hit air juggle (`SK_DRAGON_UPPER`).
4. **Leap-and-Slam Crater** — vertical evasion followed by heavy AoE landing (`SK_METEOR_FIST`).
5. **Lane-Piercing Projectile** — safe mid/long-range poke and thrower counter (`SK_CHI_WAVE`).
6. **Guard & Poise Breaker** — massive poise damage (`60+`) to crack `AI_GUARD`, Elites, and Bosses (`SK_CRESCENT_AXE`).
7. **360° Get-Off-Me Crowd Clear** — instant radial knockdown when flanked on both sides (`SK_LOTUS_SWEEP`).
8. **Dual-Direction Ground Quake** — twin ground shockwaves hitting both left and right lanes at mid-range (`SK_EARTH_STOMP`).
9. **Low-Profile Slide / Trip** — ducks under high projectiles/swings and trips foes (`SK_GALE_SLIDE`).

### Current 12-Skill Overlap Audit (Actionable Cleanup Targets)
Applying the **Zero-Duplicate Rule** to the current roster flags 3 overlap pairs to either **consolidate (remove one)** or **sharply differentiate**:

| Pair | Overlap Diagnosis | Verdict |
|---|---|---|
| `SK_PALM_BLAST` vs `SK_LOTUS_SWEEP` | Both are single-hit 360° radial knockdowns (`46px` vs `42px`). | **Differentiate or Cut:** Keep `SK_LOTUS_SWEEP` as the 360° crowd knockdown; either cut `SK_PALM_BLAST` or turn it into a tight **forward-cone guard-shattering stun blast** (`ST_STUNNED` setup, zero knockback). |
| `SK_IRON_BLITZ` vs `SK_TORNADO_KICK` | Both are forward-moving multi-hit horizontal rushes (`4.2f` vs `3.4f`). | **Differentiate or Cut:** Keep `SK_IRON_BLITZ` as the linear armored punch drill; either cut `SK_TORNADO_KICK` or make it a **controllable-Y (free-steer) crowd vortex** that pulls enemies inward. |
| `SK_DRAGON_UPPER` vs `SK_HURRICANE_UP` | Both are `vz=5.4f` rising multi-hit anti-airs on `↓↑`. | **Differentiate or Cut:** Keep `SK_DRAGON_UPPER` as a **single devastating high-launch uppercut** (`HIT_WEIGHT_LAUNCH`, huge single hitstop) and `SK_HURRICANE_UP` as a **wide 360° multi-hit aerial shredder** that clears surrounding jumpers. |

---

## 4. Frame Anatomy, Chi Economy & Risk/Reward

### 4.1 Four-Phase Skill Anatomy
Every skill MUST follow a readable arcade frame structure (never instant teleporting damage with zero telegraph or zero recovery):

1. **Ignition / Startup (`3–8f`):** 2-frame `SH_PALE`/`SH_INK` chi flash + audio cue (`SFX_SKILL`) + distinct windup silhouette.
2. **Active Window (`6–18f`):** Sweeping hitbox with per-tick `swing_hit_mask` (prevents accidental double-hits on the same frame). Multi-hit skills apply **tiny pull-in/hold pushback (`vx = 0.25f`)** on early ticks and **knockdown/launch ONLY on the final tick** so enemies never fall out mid-move.
3. **Impact Feel (*Double Dragon* 手感):** Chunky hitstop (`4–7f`), screen shake (`3–9`), victim vibration + inverse silhouette flash, and full compliance with enemy `ResistTier` and the `juggle_count < 2` cap.
4. **Recovery (`6–14f`):** Punishable on whiff so skills reward timing rather than mindless mashing.

### 4.2 Tiered Chi Cost (Stop Using Flat `cost = 28`)
Scale Chi cost to the skill's tactical power and safety:
- **Light Tactical (`18–22 Chi`):** Low-profile slide, quick lane poke, single-target reposition (`SK_GALE_SLIDE`, `SK_CHI_WAVE`).
- **Standard Signature (`26–32 Chi`):** Armored rush, anti-air launcher, guard-breaker (`SK_IRON_BLITZ`, `SK_DRAGON_UPPER`, `SK_CRESCENT_AXE`).
- **High-Impact / Crowd Clear (`36–44 Chi`):** Full 360° escape, twin shockwaves, leap-and-slam crater (`SK_LOTUS_SWEEP`, `SK_EARTH_STOMP`, `SK_METEOR_FIST`).

### 4.3 Invulnerability & Hyper-Armor Budget
Never grant full-duration invulnerability on high-damage skills — that turns skills into "press to win" buttons:
- **True Invuln (`8–14f`):** Reserved for evasion/reposition (`SK_SHADOW_DASH`, `SK_GALE_SLIDE`) and the first `6–8f` of dedicated anti-airs (`SK_DRAGON_UPPER`).
- **Hyper-Armor (No Flinch, 50% Chip Damage):** Reserved for bruiser commits (`SK_IRON_BLITZ`, `SK_METEOR_FIST` descent) so the player still pays a health tax if they recklessly armor through a boss slam.
- **No Free Invuln on Zoners/AoEs:** Projectiles (`SK_CHI_WAVE`) and ground quakes (`SK_EARTH_STOMP`) have `0–4f` invuln — positioning matters.

---

## 5. Visuals, Weapon Coexistence & Modifiers

### 5.1 Weapon-State Coexistence Rule (Mandatory)
Skills execute while the player may be holding any weapon (including `WPN_ODACHI`, `WPN_HAMMER`, etc.):
- **Pure Martial-Arts Skills** (all Kick skills, `SK_PALM_BLAST`, `SK_DRAGON_UPPER`, `SK_METEOR_FIST`): **Hide/tuck the equipped weapon** (`weapon_visible = 0`) for the duration of `ST_SKILL` so a giant sword never floats awkwardly on a spinning kick or open-palm blast.
- **Weapon-Compatible / Infused Skills** (optional future sword/weapon arts): MUST route through `get_hand_socket(body_sid, &hx, &hy)` with explicit `WZ_BEHIND`/`WZ_FRONT` layering.

### 5.2 Visual & Audio Readability (256-Color NES-Era Banks)
- **Distinct Silhouette:** Each skill must have an immediately recognizable pose + VFX signature (afterimage trail for dashes, crescent wave sprite for projectiles, expanding ground dust ring for slams, vertical slash/fist streak for risers).
- **High-Contrast 4-Shade VFX:** All skill VFX must use `SH_INK` outer outline + `SH_PALE` core gleam so they read crisply against every area palette bank (`BG`/`HERO`/`FIRE`).
- **Audio Layering:** Pair the ignition chime (`SFX_SKILL`) with a distinct execution/impact SFX (`SFX_WAVE`, `SFX_HEAVY`, `SFX_KICK`, `SFX_HIT_CRUSH`).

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
- **Level Scaling (`1..3`):** L1 = base; L2 = `+15%` dmg/poise + wider VFX; L3 = `+30%` dmg/poise + bonus tactical perk (e.g., `-4` Chi cost or `+2f` cancel advantage).

---

## 6. Data-Driven `SkillDef` Architecture

Replace the sprawling `if (sk.id == ...)` chain in `game.c` with a single `const SkillDef SKILL_DEFS[SK_COUNT]` table (mirroring `WEAPON_DEFS[]` and `ENEMY_DEFS[]`):

```c
typedef enum {
    SK_BEH_DASH_MULTI = 0,  /* Forward moving multi-hit (SK_IRON_BLITZ) */
    SK_BEH_PHASE_BACKSTAB,  /* Pass-through + rear flip (SK_SHADOW_DASH) */
    SK_BEH_RISING_LAUNCH,   /* Vertical anti-air pop (SK_DRAGON_UPPER) */
    SK_BEH_LEAP_SLAM,       /* Rise -> dive -> crater AoE (SK_METEOR_FIST) */
    SK_BEH_PROJECTILE,      /* Piercing wave (SK_CHI_WAVE) */
    SK_BEH_DUAL_WAVE,       /* Twin ground shockwaves (SK_EARTH_STOMP) */
    SK_BEH_RADIAL_BURST,    /* 360° crowd clear (SK_LOTUS_SWEEP) */
    SK_BEH_OVERHEAD_BREAK,  /* Hop + guard/poise crusher (SK_CRESCENT_AXE) */
    SK_BEH_LOW_SLIDE        /* Duck-under forward trip (SK_GALE_SLIDE) */
} SkillBehavior;

typedef struct {
    SkillId       id;
    const char   *name;
    uint8_t       slot;           /* SkillSlot (0..5) */
    uint8_t       behavior;       /* SkillBehavior */
    uint8_t       chi_cost;       /* Tiered 18..44 */
    uint8_t       startup;        /* Windup frames */
    uint8_t       active;         /* Active frames */
    uint8_t       recovery;       /* Recovery frames */
    uint8_t       invuln_frames;  /* True invuln frames */
    uint8_t       armor_frames;   /* Hyper-armor frames (50% chip) */
    uint8_t       hit_weight;     /* HitWeight */
    uint8_t       reach_x;        /* Horizontal reach / radius */
    uint8_t       depth_y;        /* Z-lane tolerance */
    uint8_t       dmg_pct;        /* % of base skill power */
    uint8_t       poise_dmg;      /* Base poise damage */
    uint8_t       weapon_visible; /* 0 = hide weapon during skill, 1 = socketed */
    uint8_t       sfx_exec;       /* Execution SFX ID */
} SkillDef;
```

---

## 7. New Skill Generation Checklist (7-Gate Test)

Before adding any new skill to `soulfist.h` / `data.c` / `data/skills_index.json`, it MUST pass all 7 gates:

1. **Zero-Duplicate Gate:** Can you name a combat situation where this skill is clearly better than every existing skill? If not, **do not add it**.
2. **Motion Coherence Gate:** Does its physical movement match its `SkillSlot` motion (`→→`, `↓↑`, or `↓→`)?
3. **Chi & Risk Gate:** Is its Chi cost proportional to its safety/damage, and is it punishable on whiff?
4. **Enemy Reaction Gate:** Does it respect `ResistTier`, `juggle_count < 2`, and combo-preserving early ticks?
5. **Weapon Coexistence Gate:** Is `weapon_visible` cleanly handled (hidden on martial-arts kicks/palms, socketed if weapon-based)?
6. **Visual & Audio Gate:** Does it have a distinct 4-shade-outlined silhouette, VFX trail, and SFX on all 256-color palette banks?
7. **Index & Drop Gate:** Is it wired to an enemy/boss drop table (ultra-rare `2%/8%/25%`) and regenerated into `data/skills_index.json` via `python3 scripts/gen_indexes.py`?
