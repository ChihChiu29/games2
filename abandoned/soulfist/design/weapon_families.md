# SOUL FIST — Weapon Families & 16-Weapon Roster (`design/weapon_families.md`)

> **Governing Principles:** [`principles/redesign.md`](../principles/redesign.md) & [`docs/pose_design.md`](../docs/pose_design.md).
> **Core Rule:** All 16 weapons belong to **6 Weapon Families**. Each Family owns its **baked `40 px` animation frames** (zero paper-doll weapon sockets). Individual weapons within a Family differentiate through:
> 1. **Multi-step `ComboSeq` bindings** (`J` R1, `K` R2, `L+J` Air, `I` L2) picking different finishers/heavies/arts from their Family's move pool.
> 2. **Non-uniform 4-phase `WeaponModProfile`** (`startup_pct`, `active_pct`, `lock_pct`, `cancel_pct`, `step_vx_pct`, `hitstop_add`, `reach_add`, `dmg_pct`, `poise_pct`).
> 3. **Feel-First Differentiation:** Steps 1–2 of `R1` are crisp *Double Dragon* stun setup; real mechanical differences live on **Step 3 Finishers, `R2`, `Air`, `L2`, and Family `ffJ`/`dfJ` skills**.

---

## 1. Weapon Family Overview (6 Families → 16 Weapons)

| Family Enum | Weapons in Family | Core Identity | Family Motion Skills (`ffJ` / `dfJ`) |
|---|---|---|---|
| **`FAM_UNARMED`** | Fists, Claws | Fastest startup, highest Chi gain, clinch/riposte & multi-hit flurries | `UNARMED_IRON_BLITZ` / `UNARMED_HURRICANE_KICK` |
| **`FAM_1H_BLADE`** | Longsword, Katana, Odachi, Estoc | Crisp cancel windows, fluid lunges, clean finishers & draw-slashes | `1H_IAI_FLASH` / `1H_CRESCENT_DRAW` |
| **`FAM_2H_HEAVY`** | Claymore, Great Axe, War Hammer | Slowed windup (`130–155%`), explosive active snap (`75–85%`), heavy hitstop & hyper-armor trades | `2H_SHOULDER_CLEAVE` / `2H_GOLF_LAUNCH` |
| **`FAM_POLEARM`** | Iron Bo, Halberd, Twinblade | Long safe `X` reach, sweet-spot pokes, 360° crowd clears | `POLE_VAULT_STRIKE` / `POLE_HELI_SWEEP` |
| **`FAM_FLEXIBLE`** | Chain Whip, Chakram, Fire Gourd | Ranged spacing, enemy yank, returning boomerang & explosive AoE | `FLEX_SNARE_YANK` / `FLEX_CYCLONE_SNAP` |
| **`FAM_SHIELD`** | Iron Buckler | High active hyper-armor, frontal battering-ram push, guard-break slams | `SHD_BULL_CHARGE` / `SHD_SHOCK_SLAM` |

---

## 2. Detailed Family & Weapon Specifications

### Family 1: `FAM_UNARMED` (2 Weapons)
- **Visual Language:** Bare knuckles / glowing Chi tape (Fists) or strapped steel talons (Claws, palette-tinted metallic pale). Full `40 px` martial artist silhouette matching `SPR_HERO_IDLE`.
- **Shared R1 Opener:** `UNARMED_JAB_1` → `UNARMED_CROSS_2`.

| Weapon | Area | DUR | Walk | `J` (`R1` ComboSeq) | `K` (`R2`) | `L+J` (`Air`) | `I` (`L2` Art, Chi) |
|---|---|---|---|---|---|---|---|
| **0. FISTS** (`WPN_NONE`) | Starter | ∞ | 1.04× | `UNARMED_JAB_1` → `UNARMED_CROSS_2` → `UNARMED_UPPERCUT` *(Launch)* | `UNARMED_KICK_SHOVE` *(Pushback)* | `UNARMED_AIR_KICK` | `UNARMED_L2_PERSEVERANCE` (45 Chi — hyper-armor roar + shockwave) |
| **1. CLAWS** (`WPN_CLAWS`) | Area 1 | 16 | 1.06× | `UNARMED_JAB_1` → `UNARMED_CROSS_2` → `UNARMED_CLAW_FLURRY` *(3-hit shred)* | `UNARMED_CLAW_XREND` *(2× vs Stunned)* | `UNARMED_AIR_KICK` | `UNARMED_L2_FERAL_FLURRY` (45 Chi — advancing 5-hit bleed lunge) |

| Weapon | `startup%` | `active%` | `lock%` | `cancel%` | `step_vx%` | `hitstop+` | `reach+` | `dmg%` | `poise%` |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **FISTS** | 75 | 85 | 70 | 140 | 110 | -1 | 0 | 100 | 100 |
| **CLAWS** | 45 | 65 | 45 | 175 | 165 | -2 | +4 | 110 | 85 |

---

### Family 2: `FAM_1H_BLADE` (4 Weapons)
- **Visual Language:** One-handed curved/straight blades baked directly into the hero's grip (`40 px` tall, canvas width `38–54 px` for extended slashes). Palette tint distinguishes steel (Longsword), pale-glint (Katana), long dark-edge (Odachi), slender needle (Estoc).
- **Shared R1 Opener:** `1H_SLASH_1` → `1H_SLASH_2`.

| Weapon | Area | DUR | Walk | `J` (`R1` ComboSeq) | `K` (`R2`) | `L+J` (`Air`) | `I` (`L2` Art, Chi) |
|---|---|---|---|---|---|---|---|
| **2. LONGSWORD** (`WPN_LONGSWORD`) | Area 0 | 20 | 1.00× | `1H_SLASH_1` → `1H_SLASH_2` → `1H_OVERHEAD_KD` *(Knockdown)* | `1H_STEP_THRUST` *(Forward lunge)* | `1H_AIR_SLASH` | `1H_L2_SQUARE_OFF` (50 Chi — guard-breaking heavy rush slash) |
| **3. KATANA** (`WPN_KATANA`) | Area 1 | 15 | 1.04× | `1H_SLASH_1` → `1H_SLASH_2` → `1H_PIERCE_PUSH` *(Fast skewer)* | `1H_DRAW_CHOP` *(High poise overhead)* | `1H_AIR_SLASH` | `1H_L2_UNSHEATHE` (55 Chi — wide flashing draw-arc, high stun) |
| **4. ODACHI** (`WPN_ODACHI`) | Area 1 | 18 | 1.00× | `1H_SLASH_1` → `1H_SLASH_2` → `1H_HEAVY_CLEAVE` *(Wide crowd KD)* | `1H_DRAW_CHOP` *(Heavy pancake)* | `1H_AIR_SLASH` | `1H_L2_DRAGON_SEVER` (60 Chi — towering wave-cleave launcher) |
| **5. ESTOC** (`WPN_ESTOC`) | Area 1 | 18 | 1.04× | `1H_SLASH_1` → `1H_SLASH_2` → `1H_PIERCE_PUSH` *(4-hit rapid chain)* | `1H_STEP_THRUST` *(Backstep + guard-pierce)* | `1H_AIR_SLASH` | `1H_L2_REPEATING_THRUST` (50 Chi — 4-hit advancing skewer barrage) |

| Weapon | `startup%` | `active%` | `lock%` | `cancel%` | `step_vx%` | `hitstop+` | `reach+` | `dmg%` | `poise%` |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **LONGSWORD** | 100 | 100 | 100 | 100 | 100 | +1 | 0 | 100 | 100 |
| **KATANA** | 55 | 65 | 50 | 155 | 185 | -1 | +4 | 108 | 95 |
| **ODACHI** | 210 | 60 | 195 | 70 | 135 | +5 | +10 | 135 | 140 |
| **ESTOC** | 40 | 60 | 40 | 175 | 190 | -2 | +6 | 88 | 80 |

---

### Family 3: `FAM_2H_HEAVY` (3 Weapons)
- **Visual Language:** Two-handed colossal weapons held across both fists (`40 px` grounded, `46 px` overhead). Slowed windups telegraph massive weight; active frames snap explosively with wide 4-shade motion smears and active hyper-armor.
- **Shared R1 Opener:** `2H_WIDE_SWEEP_1` → `2H_BACKHAND_2`.

| Weapon | Area | DUR | Walk | `J` (`R1` ComboSeq) | `K` (`R2`) | `L+J` (`Air`) | `I` (`L2` Art, Chi) |
|---|---|---|---|---|---|---|---|
| **6. CLAYMORE** (`WPN_CLAYMORE`) | Area 2 | 16 | 0.94× | `2H_WIDE_SWEEP_1` → `2H_BACKHAND_2` → `2H_OVERHEAD_CRUSH` *(Knockdown)* | `2H_SKEWER_THRUST` *(Long lunging thrust)* | `2H_AIR_PLUNGE` | `2H_L2_LIONS_CLAW` (60 Chi — armored front-flip somersault pancake slam) |
| **7. GREAT AXE** (`WPN_GREAT_AXE`) | Area 3 | 13 | 0.92× | `2H_WIDE_SWEEP_1` → `2H_OVERHEAD_CRUSH` *(2-hit brutal chop)* | `2H_HOOK_CRACK` *(Guard-shatter yank)* | `2H_AIR_PLUNGE` | `2H_L2_WARCRY_GUILLOTINE` (65 Chi — poise roar → colossal overhead cleave) |
| **8. WAR HAMMER** (`WPN_WAR_HAMMER`) | Area 0 | 12 | 0.90× | `2H_WIDE_SWEEP_1` → `2H_BACKHAND_2` → `2H_OVERHEAD_CRUSH` *(Bounce KD)* | `2H_SEISMIC_PANCAKE` *(Ground shockwave AoE)* | `2H_AIR_PLUNGE` | `2H_L2_EARTHSHAKER` (65 Chi — twin-stage ground-rupture 360° launch) |

| Weapon | `startup%` | `active%` | `lock%` | `cancel%` | `step_vx%` | `hitstop+` | `reach+` | `dmg%` | `poise%` |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **CLAYMORE** | 180 | 65 | 170 | 75 | 145 | +5 | +6 | 118 | 130 |
| **GREAT AXE** | 240 | 55 | 225 | 60 | 90 | +8 | +2 | 135 | 155 |
| **WAR HAMMER** | 300 | 50 | 280 | 55 | 55 | +11 | 0 | 130 | 180 |

---

### Family 4: `FAM_POLEARM` (3 Weapons)
- **Visual Language:** Long two-handed shafts extending up to `54–58 px` canvas width. Clear tip highlight (`SH_PALE`) sells sweet-spot spacing.
- **Shared R1 Opener:** `POLE_POKE_1` → `POLE_SHAFT_2`.

| Weapon | Area | DUR | Walk | `J` (`R1` ComboSeq) | `K` (`R2`) | `L+J` (`Air`) | `I` (`L2` Art, Chi) |
|---|---|---|---|---|---|---|---|
| **9. IRON BO** (`WPN_IRON_BO`) | Area 0 | 24 | 1.00× | `POLE_POKE_1` → `POLE_SHAFT_2` → `POLE_SPIN_FINISH` *(Pushback)* | `POLE_WHIRLWIND_360` *(360° crowd clear)* | `POLE_AIR_DIVE` | `POLE_L2_VAULT_SLAM` (50 Chi — high vault leap into AoE crater) |
| **10. HALBERD** (`WPN_HALBERD`) | Area 2 | 16 | 0.96× | `POLE_POKE_1` → `POLE_SHAFT_2` → `POLE_SPIN_FINISH` *(Heavy cleave)* | `POLE_WIDE_CLEAVE` *(Delayed wide sweep)* | `POLE_AIR_DIVE` | `POLE_L2_PHANTOM_GLAIVE` (55 Chi — phantom step-thrust + sweeping follow-up) |
| **11. TWINBLADE** (`WPN_TWINBLADE`) | Area 2 | 17 | 1.02× | `POLE_POKE_1` → `POLE_SPIN_FINISH` → `POLE_SPIN_FINISH` *(Multi-hit spin)* | `POLE_CORKSCREW` *(Advancing drill thrust)* | `POLE_AIR_DIVE` | `POLE_L2_TORNADO` (55 Chi — steerable 360° multi-hit cyclone) |

| Weapon | `startup%` | `active%` | `lock%` | `cancel%` | `step_vx%` | `hitstop+` | `reach+` | `dmg%` | `poise%` |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **IRON BO** | 95 | 95 | 95 | 115 | 110 | 0 | 0 | 95 | 105 |
| **HALBERD** | 200 | 65 | 185 | 70 | 100 | +5 | +8 | 128 | 135 |
| **TWINBLADE** | 50 | 75 | 50 | 165 | 155 | -2 | +2 | 105 | 88 |

---

### Family 5: `FAM_FLEXIBLE` (3 Weapons)
- **Visual Language:** Long-range whip lashes, curved chakram arcs, and glowing pyro gourd lobs baked into crisp `40 px` hero stances.
- **Shared R1 Opener:** `FLEX_LASH_1` → `FLEX_SNAP_2`.

| Weapon | Area | DUR | Walk | `J` (`R1` ComboSeq) | `K` (`R2`) | `L+J` (`Air`) | `I` (`L2` Art, Chi) |
|---|---|---|---|---|---|---|---|
| **12. CHAIN WHIP** (`WPN_WHIP`) | Area 0 | 15 | 1.00× | `FLEX_LASH_1` → `FLEX_SNAP_2` → `FLEX_YANK_PULL` *(Pulls target in)* | `FLEX_OVERHEAD_SNAP` *(68px knockdown)* | `FLEX_AIR_LASH` | `FLEX_L2_CHAIN_STORM` (55 Chi — 360° 3-tick chain vortex) |
| **13. CHAKRAM** (`WPN_CHAKRAM`) | Area 2 | 16 | 1.04× | `FLEX_LASH_1` → `FLEX_SNAP_2` → `FLEX_YANK_PULL` *(Curved double-cut)* | `FLEX_BOOMERANG` *(Returning throw 2×)* | `FLEX_AIR_LASH` | `FLEX_L2_ORBIT_RINGS` (55 Chi — 3 orbiting rings shred nearby mobs) |
| **14. FIRE GOURD** (`WPN_GOURD`) | Area 0 | 6 | 1.00× | `FLEX_BOMB_LOB` *(110px parabolic blast)* | `FLEX_BOMB_ROLL` *(Short-fuse floor roll)* | `FLEX_AIR_LASH` | `FLEX_L2_CHAOS_STORM` (60 Chi — triple firebomb carpet detonation) |

| Weapon | `startup%` | `active%` | `lock%` | `cancel%` | `step_vx%` | `hitstop+` | `reach+` | `dmg%` | `poise%` |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **CHAIN WHIP** | 135 | 85 | 130 | 90 | 75 | +2 | +10 | 100 | 105 |
| **CHAKRAM** | 50 | 70 | 50 | 160 | 150 | -2 | 0 | 105 | 88 |
| **FIRE GOURD** | 190 | 90 | 180 | 75 | 60 | +4 | 0 | 145 | 140 |

---

### Family 6: `FAM_SHIELD` (1 Weapon)
- **Visual Language:** Heavy iron buckler/greatshield braced squarely in front of the hero's chest (`40 px` silhouette). Active frames carry the highest player hyper-armor in the game.

| Weapon | Area | DUR | Walk | `J` (`R1` ComboSeq) | `K` (`R2`) | `L+J` (`Air`) | `I` (`L2` Art, Chi) |
|---|---|---|---|---|---|---|---|
| **15. IRON BUCKLER** (`WPN_SHIELD`) | Area 0 | 26 | 0.96× | `SHD_BASH_1` → `SHD_RIM_UPPER_2` *(Armored 2-hit stun)* | `SHD_CHARGE` *(Armored knockdown ram)* | `SHD_AIR_DROP` | `SHD_L2_SHIELD_CRASH` (55 Chi — unstoppable full-screen battering slam) |

| Weapon | `startup%` | `active%` | `lock%` | `cancel%` | `step_vx%` | `hitstop+` | `reach+` | `dmg%` | `poise%` |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **IRON BUCKLER** | 110 | 90 | 105 | 105 | 140 | +3 | 0 | 92 | 150 |
