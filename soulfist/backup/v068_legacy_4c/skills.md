# SOUL FIST — Per-Family Farmable Skills (`design/skills.md`)

> **Governing Principles:** [`principles/redesign.md`](../principles/redesign.md) & [`design/characters.md`](characters.md).
> **Farming Vision:** Start with **10 strictly distinct skills per Weapon Family (60 total)**, scaling to **O(100)** over time.
> **6 Equippable Motion Slots:** `ffJ` (`→→+J`), `duJ` (`↓↑+J`), `dfJ` (`↓→+J`), `ffK` (`→→+K`), `duK` (`↓↑+K`), `dfK` (`↓→+K`).
> **Context Tags:** `GROUND` (ground only), `AIR_ONLY` (triggers only when airborne `z > 0` using the same motion key!), `BOTH` (works grounded or airborne).
> **Zero-Duplicate Rule:** Every skill in a family differs in at least 2 of `{Context, Hit Outcome, Trajectory/Reach, Armor/Chi Risk}`. Every character in that family renders **their own bespoke animation** for the skill.

---

## Family 1: `FAM_UNARMED` (10 Skills — Shared by **KAI** & **KURO**)

| # | Skill ID | Name | Context | Default Slot | Chi | Outcome | Poise | Mechanical Identity & Character Flavor (`KAI` vs `KURO`) |
|---:|---|---|---|---|---:|---|---:|---|
| 1 | `SK_U_BLITZ` | **IRON BLITZ** | `GROUND` | `ffJ` | 20 | `STUN` (3-hit) | 28 | Fast armored forward rush (3 rapid hits). **KAI:** blazing shoulder-punch flurry; **KURO:** low hunched violet-claw shred dash. |
| 2 | `SK_U_DRAGON_UPPER` | **RISING DRAGON** | `GROUND` | `duJ` | 26 | `LAUNCH` | 36 | Invulnerable-startup anti-air rising strike (`z +34px`). **KAI:** golden chi uppercut; **KURO:** crimson-violet flaming claw uppercut (*Oniyaki*-inspired). |
| 3 | `SK_U_GROUND_WAVE` | **SOUL WAVE** | `GROUND` | `dfJ` | 24 | `PROJECTILE` | 20 | Low ground-hugging energy projectile (`110px` range). **KAI:** golden twin-palm Chi wave; **KURO:** crawling violet-flame ground arc (*Yami Barai*-inspired). |
| 4 | `SK_U_HURRICANE` | **HURRICANE SPIN** | `BOTH` | `ffK` | 28 | `MULTI_HIT` (360°) | 34 | Advancing 360° crowd-clear spin (4 hits). **KAI:** classic helicopter hurricane kick; **KURO:** twisting violet-flame scythe kick cyclone. |
| 5 | `SK_U_METEOR_DROP` | **METEOR HEEL** | `AIR_ONLY` | `dfK` | 24 | `KNOCKDOWN` (AoE) | 42 | Steep diagonal air-to-ground dive slam + landing shockwave. **KAI:** golden axe-heel meteor drop; **KURO:** violet-flame double-claw ground crater. |
| 6 | `SK_U_SHADOW_STEP` | **PHANTOM STEP** | `GROUND` | `dfK` | 18 | `EVADE` + Backstab | 16 | `12f` invuln phase-through dash behind enemy + auto-flip + stun tap. **KAI:** crisp martial slip-step; **KURO:** eerie violet afterimage vanish. |
| 7 | `SK_U_SHATTER_PALM` | **SHATTER PALM** | `GROUND` | `duK` | 30 | `GUARD_BREAK` | 65 | Short-range explosive palm that **deletes enemy projectiles** & shatters guards. **KAI:** golden shock-palm; **KURO:** violet cursed palm burst. |
| 8 | `SK_U_GALE_SLIDE` | **GALE SLIDE** | `GROUND` | `ffK` | 18 | `KNOCKDOWN` (Trip) | 22 | Low-profile sliding sweep (`evade_high` ducks projectiles/high swings) tripping a line of foes. **KAI:** baseball shin-slide; **KURO:** low crouched claw-skid. |
| 9 | `SK_U_AIR_BARRAGE` | **SKY REND** | `AIR_ONLY` | `ffJ` | 24 | `MULTI_HIT` (Juggle) | 26 | Stalls mid-air briefly to land 3 rapid juggle hits that keep airborne enemies aloft. **KAI:** rapid triple air-kick; **KURO:** wild mid-air triple violet claw slash. |
| 10 | `SK_U_EARTH_STOMP` | **EARTH STOMP** | `GROUND` | `duK` | 32 | `LAUNCH` (360° AoE) | 48 | Heavy armored foot stomp launching all grounded enemies within `52px`. **KAI:** temple seismic stomp; **KURO:** violet flame-ring eruption underfoot. |

---

## Family 2: `FAM_1H_BLADE` (10 Skills — Shared by **SHION** & **ALDRIC**)

| # | Skill ID | Name | Context | Default Slot | Chi | Outcome | Poise | Mechanical Identity & Character Flavor (`SHION` vs `ALDRIC`) |
|---:|---|---|---|---|---:|---|---:|---|
| 1 | `SK_B_IAI_FLASH` | **IAI FLASH** | `GROUND` | `ffJ` | 24 | `STUN` (Piercing) | 30 | Lightning `56px` forward draw-dash slicing through a line of foes. **SHION:** crouched pale blink-draw; **ALDRIC:** armored forward saber-rush. |
| 2 | `SK_B_SWALLOW_ARC` | **SWALLOW FLASH** | `AIR_ONLY` | `dfJ` | 28 | `KNOCKDOWN` (Arc) | 40 | Iconic **mid-air** sweeping flaming crescent slash that hangs briefly & carves a wide downward arc. **SHION:** *Tsubame Gaeshi*-inspired back-flipping flaming swallow crescent; **ALDRIC:** heavy airborne sun-cleave arc. |
| 3 | `SK_B_RISING_FANG` | **RISING FANG** | `GROUND` | `duJ` | 24 | `LAUNCH` | 34 | Sweeping upward diagonal slash launching foes high (`z +32px`) to set up `AIR_ONLY` skills. **SHION:** fluid low-to-high snow-draw; **ALDRIC:** heavy rising broadsword cut. |
| 4 | `SK_B_CRESCENT_WAVE` | **MOON CRESCENT** | `GROUND` | `dfJ` | 26 | `PROJECTILE` | 22 | Fires a tall vertical vacuum/flame blade crescent (`96px` range). **SHION:** icy-blue crescent wind slash; **ALDRIC:** golden vertical sword beam. |
| 5 | `SK_B_GUARD_BREAKER` | **SQUARE OFF** | `GROUND` | `ffK` | 30 | `GUARD_BREAK` | 68 | Armored step-in heavy cleave built to crack shielding Elites/Bosses. **SHION:** two-handed downward iai sever; **ALDRIC:** classic Dark Souls *Square Off* lunge. |
| 6 | `SK_B_REPEATING_THRUST` | **NEEDLE BARRAGE** | `GROUND` | `dfK` | 26 | `MULTI_HIT` (4-hit) | 32 | Rapid advancing 4-poke skewer locking targets in hitstun. **SHION:** blur of precision katana thrusts; **ALDRIC:** relentless armored half-swording jabs. |
| 7 | `SK_B_BACKSTEP_SLASH` | **MIST RETREAT** | `GROUND` | `duK` | 20 | `EVADE` + Counter | 24 | Instant `8f` invuln backstep hop immediately followed by a long-reach counter slash. **SHION:** drifting petal fade-cut; **ALDRIC:** shield-hand feint into riposte. |
| 8 | `SK_B_HELM_SPLITTER` | **HELM SPLITTER** | `AIR_ONLY` | `duK` | 28 | `KNOCKDOWN` (Bounce) | 50 | Plunging vertical overhead sword drop from mid-air that bounces enemies off the pavement. **SHION:** falling lotus vertical cleave; **ALDRIC:** thunderous knight plunge. |
| 9 | `SK_B_WHIRL_DRAW` | **PETAL WHIRL** | `GROUND` | `ffK` | 28 | `KNOCKDOWN` (360°) | 36 | Tight 360° spinning slash clearing surround crowds on both sides. **SHION:** spinning snow-blossom circle; **ALDRIC:** wide two-handed steel whirlwind. |
| 10 | `SK_B_AIR_DASH_CUT` | **SKY SWALLOW** | `AIR_ONLY` | `ffJ` | 22 | `STUN` (Air-Dash) | 24 | Horizontal mid-air dash slash (`48px` air carry) for extending aerial combos or crossing over bosses. **SHION:** weightless horizontal air-iai; **ALDRIC:** armored flying shoulder-slash. |

---

## Family 3: `FAM_2H_HEAVY` (10 Skills — **GORR**)

| # | Skill ID | Name | Context | Default Slot | Chi | Outcome | Poise | Mechanical Identity |
|---:|---|---|---|---|---:|---|---:|---|
| 1 | `SK_H_SHOULDER_CLEAVE` | **IRON RAM** | `GROUND` | `ffJ` | 24 | `STUN` (Armored) | 40 | Full hyper-armor shoulder barge into heavy horizontal swing. |
| 2 | `SK_H_GOLF_LAUNCH` | **SKY BREAKER** | `GROUND` | `duJ` | 28 | `LAUNCH` | 52 | Low sweeping upward golf-swing sending even Elites flying skyward. |
| 3 | `SK_H_SEISMIC_WAVE` | **FAULT LINE** | `GROUND` | `dfJ` | 30 | `PROJECTILE` (Ground) | 45 | Overhead smash sending a rolling line of 3 erupting stone spikes (`90px`). |
| 4 | `SK_H_LIONS_CLAW` | **COLOSSUS FLIP** | `GROUND` | `ffK` | 36 | `KNOCKDOWN` (Pancake) | 75 | Unstoppable armored front-flip somersault hammer pancake slam. |
| 5 | `SK_H_WARCRY_ROAR` | **TITAN ROAR** | `GROUND` | `duK` | 26 | `GUARD_BREAK` (360°) | 55 | Point-blank shockwave roar shattering guards + granting `180f` extra poise armor. |
| 6 | `SK_H_EARTHSHAKER` | **EARTHSHAKER** | `GROUND` | `dfK` | 38 | `LAUNCH` (360° AoE) | 68 | Drive weapon into street → delayed massive `64px` 360° shockwave eruption. |
| 7 | `SK_H_METEOR_ANVIL` | **ANVIL DROP** | `AIR_ONLY` | `dfK` | 30 | `KNOCKDOWN` (Crater) | 65 | Heavy straight-down mid-air hammer crash with wide shockwave ring. |
| 8 | `SK_H_HOOK_DRAG` | **SKULL HOOK** | `GROUND` | `ffJ` | 22 | `PULL` + Stun | 36 | Long-reach reverse drag that yanks mid-range foes right into point-blank smash range. |
| 9 | `SK_H_CYCLONE_SWING` | **IRON MILL** | `GROUND` | `ffK` | 34 | `MULTI_HIT` (360°) | 48 | 2-rotation heavy armored hurricane swing sending crowds flying outward. |
| 10 | `SK_H_AIR_CLEAVE` | **CRUSHING ARC** | `AIR_ONLY` | `ffJ` | 24 | `KNOCKDOWN` | 44 | Massive sweeping mid-air diagonal slam that bats airborne foes into the floor. |

---

## Family 4: `FAM_POLEARM` (10 Skills — **JIN**)

| # | Skill ID | Name | Context | Default Slot | Chi | Outcome | Poise | Mechanical Identity |
|---:|---|---|---|---|---:|---|---:|---|
| 1 | `SK_P_VAULT_STRIKE` | **POLE VAULT** | `GROUND` | `ffJ` | 22 | `LAUNCH` (Gap-Close) | 28 | Plant staff tip, vault `60px` forward over low attacks, and land with a vaulting strike (leaves player airborne if cancelled!). |
| 2 | `SK_P_SKY_VAULT` | **CLOUD LEAP** | `GROUND` | `duJ` | 20 | `LAUNCH` + Air-Rise | 30 | Vertical staff springboard launch sending both Jin and the enemy high into the air for `AIR_ONLY` combos. |
| 3 | `SK_P_LONG_SKEWER` | **DRAGON THRUST** | `GROUND` | `dfJ` | 24 | `STUN` (Long Reach) | 34 | `66px` sweet-spot maximum-range piercing thrust with bonus tip damage. |
| 4 | `SK_P_HELI_SWEEP` | **LOTUS WHIRL** | `GROUND` | `ffK` | 26 | `MULTI_HIT` (360°) | 32 | Rapid overhead-to-low 360° staff spin clearing crowds on both flanks. |
| 5 | `SK_P_AIR_HELI` | **SKY PROPELLER** | `AIR_ONLY` | `duJ` | 24 | `MULTI_HIT` (Hover) | 26 | Spins staff overhead in mid-air to hover `18f`, shredding enemies directly below/beside. |
| 6 | `SK_P_METEOR_POLE` | **HEAVEN DIVE** | `AIR_ONLY` | `dfK` | 28 | `KNOCKDOWN` (AoE) | 48 | Steep angled spear/staff meteor dive from high altitude into a ground shockwave. |
| 7 | `SK_P_CORKSCREW` | **GALE DRILL** | `BOTH` | `ffK` | 28 | `MULTI_HIT` (4-hit) | 36 | Advancing spinning corkscrew drill that carries enemies forward (`works ground & air!`). |
| 8 | `SK_P_DEFLECT_SPIN` | **WIND WALL** | `GROUND` | `duK` | 22 | `GUARD_BREAK` + Deflect | 30 | Rapid front baton-wheel that **destroys incoming projectiles** and knocks back attackers. |
| 9 | `SK_P_SWEEP_TRIP` | **LOW REED** | `GROUND` | `dfK` | 18 | `KNOCKDOWN` (Trip) | 24 | Wide `58px` ankle-level sweep tripping every grounded enemy in front. |
| 10 | `SK_P_AIR_KICKOFF` | **SWALLOW VAULT** | `AIR_ONLY` | `ffJ` | 20 | `STUN` + Re-Bounce | 22 | Mid-air downward staff poke that bounces Jin back upward on hit for infinite-style air mastery. |

---

## Family 5: `FAM_FLEXIBLE` (10 Skills — **VERA**)

| # | Skill ID | Name | Context | Default Slot | Chi | Outcome | Poise | Mechanical Identity |
|---:|---|---|---|---|---:|---|---:|---|
| 1 | `SK_F_SNARE_YANK` | **CHAIN SNARE** | `GROUND` | `ffJ` | 20 | `PULL` + Stun | 26 | `74px` horizontal chain lash that hooks and yanks distant enemies right in front of Vera. |
| 2 | `SK_F_SKY_LASH` | **VIPER RISE** | `GROUND` | `duJ` | 22 | `LAUNCH` | 30 | Diagonal upward cracking whip snap anti-air that pops enemies high. |
| 3 | `SK_F_CRACK_WAVE` | **SONIC CRACK** | `GROUND` | `dfJ` | 26 | `GUARD_BREAK` (Tip) | 52 | Precision `78px` whip crack whose sweet-spot tip explodes in a guard-breaking sonic pop. |
| 4 | `SK_F_CYCLONE_SNAP` | **CHAIN VORTEX** | `GROUND` | `ffK` | 30 | `MULTI_HIT` (360°) | 34 | Wide `56px`-radius 3-tick 360° spinning chain storm holding crowds at bay. |
| 5 | `SK_F_GROUND_BIND` | **ANKLE BIND** | `GROUND` | `dfK` | 24 | `KNOCKDOWN` (Trip) | 28 | Low ground-hugging serpentine lash that trips and slows enemies across `70px`. |
| 6 | `SK_F_BACKFLIP_LASH` | **SERPENT FADE** | `GROUND` | `duK` | 22 | `EVADE` + Lash | 20 | `10f` invuln acrobat backflip while snapping a defensive whip arc forward. |
| 7 | `SK_F_AIR_WHIP` | **AIR COIL** | `AIR_ONLY` | `ffJ` | 22 | `STUN` (Diagonal) | 24 | Mid-air downward diagonal `64px` whip lash that stalls Vera's fall briefly. |
| 8 | `SK_F_AIR_SLAM` | **GRAVITY SNARE** | `AIR_ONLY` | `dfK` | 28 | `KNOCKDOWN` (Slam) | 44 | Hooks a grounded or airborne target from mid-air and slams them hard into the street. |
| 9 | `SK_F_FLURRY_LASH` | **THOUSAND COILS** | `GROUND` | `ffJ` | 28 | `MULTI_HIT` (5-hit) | 30 | Stationary rapid-fire 5-crack chain barrage shredding a cone in front. |
| 10 | `SK_F_SPARK_DROP` | **CINDER SNAP** | `BOTH` | `duK` | 30 | `PROJECTILE` (AoE) | 38 | Flicks an incendiary spark along the chain that detonates in a delayed `40px` blast at tip range. |

---

## Family 6: `FAM_SHIELD` (10 Skills — **BROM**)

| # | Skill ID | Name | Context | Default Slot | Chi | Outcome | Poise | Mechanical Identity |
|---:|---|---|---|---|---:|---|---:|---|
| 1 | `SK_S_BULL_CHARGE` | **BULL CHARGE** | `GROUND` | `ffJ` | 24 | `KNOCKDOWN` (Ram) | 48 | Full frontal hyper-armor `72px` battering-ram charge bulldozing every enemy in lane. |
| 2 | `SK_S_RIM_LAUNCH` | **AEGIS UPPER** | `GROUND` | `duJ` | 24 | `LAUNCH` | 42 | Armored upward shield-rim scoop launching foes overhead. |
| 3 | `SK_S_SHOCK_SLAM` | **BASTION SLAM** | `GROUND` | `dfJ` | 28 | `GUARD_BREAK` (AoE) | 64 | Slams greatshield flat into the pavement, sending a `52px` frontal shockwave. |
| 4 | `SK_S_FORTRESS_ROAR` | **IRON VOW** | `GROUND` | `duK` | 26 | `GUARD_BREAK` + Buff | 40 | Clangs shield with gauntlet for a shockwave stun + `180f` super-armor buff. |
| 5 | `SK_S_SHIELD_THROW` | **AEGIS DISC** | `GROUND` | `dfK` | 28 | `PROJECTILE` (Return) | 34 | Hurls spinning greatshield `96px` forward and catches it on the return (hits twice!). |
| 6 | `SK_S_CRUSH_PRESS` | **IRON PRESS** | `GROUND` | `ffK` | 32 | `KNOCKDOWN` (Bounce) | 60 | Armored short hop into crushing two-handed downward shield press. |
| 7 | `SK_S_AIR_METEOR` | **FORTRESS DROP** | `AIR_ONLY` | `dfK` | 28 | `KNOCKDOWN` (Crater) | 62 | Mid-air shield-first cannonball slam flattening everything in a `48px` circle. |
| 8 | `SK_S_SPIN_WALL` | **IRON CAROUSEL** | `GROUND` | `ffK` | 30 | `MULTI_HIT` (360°) | 44 | Armored 360° spinning shield sweep knocking surround mobs away cleanly. |
| 9 | `SK_S_COUNTER_BASH` | **REPRISAL BASH** | `GROUND` | `duK` | 22 | `STUN` (Counter) | 55 | `14f` armored brace stance; absorbing any hit triggers an instant double-damage shield bash. |
| 10 | `SK_S_AIR_RAM` | **SKY BATTER** | `AIR_ONLY` | `ffJ` | 24 | `KNOCKDOWN` (Air-Ram) | 40 | Horizontal armored mid-air shield ram knocking flying/jumping enemies across the screen. |

---

## Summary
- **60 Distinct Per-Family Skills** (`10` per family across `6` families), including **13 dedicated `AIR_ONLY` skills** and **3 `BOTH` ground/air skills**.
- **6 Equippable Slots** (`ffJ`, `duJ`, `dfJ`, `ffK`, `duK`, `dfK`) — players freely mix ground and `AIR_ONLY` skills across slots.
- **Scalable to O(100):** adding skill #11..#18 to any family simply adds a new row here and 1–2 character-specific 16-color animations for the characters in that family.
