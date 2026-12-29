# SOUL FIST — Fixed Character Movesets & Unlimited Skill Growth (`design/skills.md`)

> **Governing Principles:** [`principles/redesign.md`](../principles/redesign.md) & [`docs/skill_design.md`](../docs/skill_design.md) (v0.80+).
> **Architecture:** **Archetype-First Roster** + **Fixed Character Movesets** (zero skill-scroll farming, zero equip-skill menu, zero `fdfJ`) + **Single-Button `J` Arcade Motions** (`dfJ`, `duJ`, `ffJ`, `dfdfJ` Ult 1, `duduJ` Ult 2) + **Unlimited `Lv.1 → ∞` Per-Skill Focus** + **Soul Attributes (`VIT`/`STR`/`AGI`/`CHI`)** + **Diablo Relics**.

---

## Part 1: Locked Core Trio (v0.80)

### 1. KUROGAMI (黑神) (`CHAR_KURO` — *Damage & Combo Assassin*, *Iori Yagami*-inspired)

| Input | Resource | Skill ID | Anim ID | Name | Combat Job | Unlimited `Lv.1 → ∞` Upgrade Focus |
|---|---|---|---|---|---|---|
| `J-J-J` | Free | `BASIC_KURO_CLAW` | `kuro_r1_rake/backclaw/xrend` | **Violet Claw Combo** | 3-hit bread-and-butter (`Air+J` air claw) | Scales with `STR` / `AGI` |
| `dfJ` | **CHI** (22) | `SIG_KURO_DARK_HOOK` | `kuro_sig_dark_hook` | **108th: Dark Crescent** (百八式·暗勾手) | Full-screen ground OTG flame wave (**no enemy-seeking**) | **Geometric Wild Wave Paths & Count:** straight OTG wave → `Lv.3+` sinusoidal Z-lane weaving → `Lv.10+` outward-spiraling / circular flame waves |
| `duJ` | **CHI** (26) | `SIG_KURO_ONI_BLAZE` | `kuro_sig_oni_blaze` | **100th: Oni Blaze** (百式·鬼燃烧) | Invuln rising anti-air flame uppercut | **Width + Height + Knockback Launch + Flame Heat:** scales both flame width & height, launches enemies dramatically further/higher, raw damage & color shift (`Violet → Crimson → White-Hot → Blue Plasma`) |
| `ffJ` | **CHI** (28) | `SIG_KURO_DUSK_MOON` | `kuro_sig_dusk_moon` | **212th: Dusk Moon** (二百十二式·琴月阴) | Armored **UNBLOCKABLE** rush-grab that **hits/drags ALL enemies along the path** | **Sprint Path & Burning Ground Trail:** longer rush path + bigger crowd slam + **lingering ground-burn fire zones & burn DoT ticks** |
| `dfdfJ` | **ULT 1** (100 Condensed Chi) | `ULT_KURO_EIGHT_MAIDENS` | `kuro_sk_blitz` + `kuro_sig_dusk_moon` | **1211th: Eight Maidens** (禁千二百十一式·八稚女) | **KOF Super-Freeze** (screen darken + time pause) dash-grab X-slash storm + pillar nuke | **Slash Count & KOF '97 MAX Evolution:** `8 → 16+` anime X-slashes; at **`Lv.10+`** upgrades to **MAX Super (rapid ground-hammering slams + massive pillar nuke)** |
| `duduJ` | **ULT 2** (100 Condensed Chi) | `ULT_KURO_PHANTOM_GALE` | `kuro_sk_shadow_step` | **Phantom Gale** (屑风) | Instant behind-enemy blink + **Bullet-Time Slowdown (`0.32×`)** combo starter | **Bullet-Time Duration + Backstab Crit ×:** longer enemy slowdown window, higher backstab crit (`2× → 8×+`), & `Lv.5+` exploding shadow decoy |

---

### 2. SHION (紫苑) (`CHAR_SHION` — *Long-Range Iai Cleaver & Precision Zoner*, *Ukyo Tachibana*-inspired)

| Input | Resource | Skill ID | Anim ID | Name | Combat Job | Unlimited `Lv.1 → ∞` Upgrade Focus |
|---|---|---|---|---|---|---|
| `J-J-J` | Free | `BASIC_SHION_IAI` | `shion_r1_draw/return/flash_cut` | **Snow-Draw Combo** | 3-hit long-reach katana combo (`Air+J` air cut) | Scales with `STR` / `AGI` |
| `dfJ` | **CHI** (24) | `SIG_SHION_HORIZON` | `shion_sig_horizon_draw` | **Horizon Draw** (横斩) | Razor horizontal iai cleave with scaled 16-color slash-arc VFX | **Slash Beam Length (`58px → Full-Screen 320px+`):** grows a crisp 16-color horizontal slash-arc beam across the entire screen (never stretches Shion's sprite) |
| `duJ` | **CHI** (26) | `SIG_SHION_SWALLOW` | `shion_sig_swallow` | **Swallow Return** (燕返) | Leaping fiery-gold & ice crescent arc (works Ground & Air!) | **Arc Radius & Flame-Swallow Echoes:** huge sweeping crescent + `Lv.4+` twin/triple delayed fiery swallow arcs |
| `ffJ` | **CHI** (24) | `SIG_SHION_PHANTOM` | `shion_sig_phantom_step` | **Afterimage Step-Cut** (残像踏前斩) | Invuln phase-through dash slicing every enemy along the line | **Dash Distance & Afterimage Echo Cuts:** dashes `95 → 220px+` through crowds leaving `1 → 4+` delayed pale afterimage slashes |
| `dfdfJ` | **ULT 1** (100 Condensed Chi) | `ULT_SHION_MOONLIT` | `shion_ult_moonlit` | **Moonlit Sever** (秘剑·月华断) | **Super-Freeze** screen-wide moonlit dimension cut + resheath detonation | **Cut Count & Screen-Wide Cleave:** `4 → 12+` crisscrossing icy-gold slash lines across the lane that all detonate when Shion clicks his katana back into the scabbard |
| `duduJ` | **ULT 2** (100 Condensed Chi) | `ULT_SHION_MIRROR` | `shion_sk_counter` | **Mirror Stance** (无心·镜反) | Serene counter-draw stance → time-freeze riposte flurry | **Counter Flurry & Shockwave Width:** absorbing any hit triggers instant time-stop rapid iai flurry with massive scaling cleave width |

---

### 3. KAI (凯) (`CHAR_KAI` — *All-Rounder Bruiser & Poise Breaker*, *Street Fighter Ryu*-inspired)

| Input | Resource | Skill ID | Anim ID | Name | Combat Job | Unlimited `Lv.1 → ∞` Upgrade Focus |
|---|---|---|---|---|---|---|
| `J-J-J` | Free | `BASIC_KAI_KARATE` | `kai_r1_jab/cross/uppercut` | **Dragon Karate Combo** | 3-hit high-poise martial combo (`Air+J` flying kick) | Scales with `STR` / `AGI` |
| `dfJ` | **CHI** (22) | `SIG_KAI_HADOU` | `kai_sig_hadou` | **Hadou Pulse** (波动拳) | Classic straight cyan energy blast (destroys enemy fireballs) | **Orb Size, Piercing & Multi-Hit Shockwave:** grows from single orb into a massive piercing multi-hit cyan energy wave |
| `duJ` | **CHI** (26) | `SIG_KAI_SHORYU` | `kai_sig_shoryu` | **Rising Dragon** (升龙拳) | Invuln corkscrew vertical uppercut & premier poise breaker | **Height, Spiral Multi-Hits & Guard Shatter:** `1 → 3 → 6+` rising cyan-white spiral hits with massive launch & instant Elite guard-break |
| `ffJ` | **CHI** (24) | `SIG_KAI_HURRICANE` | `kai_sig_hurricane` | **Hurricane Kick** (旋风腿) | Hovering spinning tornado kick passing over low attacks | **Spin Distance & 360° Vacuum Vortex:** travels further across the lane while pulling nearby enemies into the multi-hit tornado |
| `dfdfJ` | **ULT 1** (100 Condensed Chi) | `ULT_KAI_SHINKU` | `kai_ult_shinku` | **Shinku Hadou Cannon** (真空波动炮) | **Super-Freeze** sustained full-screen cyan-white laser beam | **Beam Thickness & Hit Count:** `8 → 24+` blazing full-screen cannon ticks that shred crowds & push bosses across the stage |

---

## Part 2: Roster Archive (Future Characters)

### ALDRIC (`CHAR_ALDRIC` — `FAM_1H_BLADE`, *Iron Vanguard Knight*)
| # | Skill ID | Anim ID | Name | Context | Default Slot | Chi | Outcome | Poise | Mechanical Identity |
|---:|---|---|---|---|---|---:|---|---:|---|
| 1 | `SIG_ALDRIC_SUN_CLEAVE` | `aldric_sig_sun_cleave` | **SOLAR CLEAVE** | `GROUND` | `ffK` | 30 | `KNOCKDOWN` (Heavy) | 66 | Hyper-armored two-handed overhead sunlit broadsword slam creating a short golden shockwave cone. |
| 2 | `SIG_ALDRIC_VANGUARD` | `aldric_sig_vanguard` | **VANGUARD CHARGE** | `GROUND` | `ffJ` | 26 | `STUN` (Armored Ram) | 50 | Full-plate forward shoulder-and-blade charge bulldozing through light projectiles and pinning foes back. |
| 3 | `SIG_ALDRIC_OATH_PARRY` | `aldric_sig_oath_parry` | **OATH RIPOSTE** | `GROUND` | `duK` | 24 | `GUARD_BREAK` (Counter) | 60 | `12f` armored half-sword guard stance; absorbing any hit triggers an instant golden counter-thrust. |

---

## Part 2: Audited Per-Family Farmable Skills (Quality over Quantity)

> **Audit Summary (v0.69):** Removed **13 overlapping/filler skills** across the 6 families so every surviving skill has a distinct combat purpose and zero overlap with Character-Specific Signature Skills:
> - `FAM_UNARMED`: Cut `SK_U_DRAGON_UPPER` (overlapped Kuro's `百式·鬼燃烧` & Kai's `双龙膝袭`), `SK_U_GROUND_WAVE` (overlapped Kuro's `百八式·暗勾手`), `SK_U_HURRICANE` (moved to Kai's signature `旋风腿`). **7 razor-sharp skills remain.**
> - `FAM_1H_BLADE`: Cut `SK_B_SWALLOW_ARC` (moved to Shion's signature `燕返`) and `SK_B_IAI_FLASH` (overlapped Shion's `残像踏前斩` & Aldric's `Vanguard Charge`). **8 razor-sharp skills remain.**
> - `FAM_2H_HEAVY`: Cut `SK_H_EARTHSHAKER` (redundant 3rd 360° AoE beside `TITAN ROAR` & `IRON MILL`) and `SK_H_AIR_CLEAVE` (redundant beside `ANVIL DROP`). **8 skills remain.**
> - `FAM_POLEARM`: Cut `SK_P_VAULT_STRIKE` (overlapped `CLOUD LEAP`) and `SK_P_AIR_KICKOFF` (redundant beside `SKY PROPELLER`). **8 skills remain.**
> - `FAM_FLEXIBLE`: Cut `SK_F_AIR_WHIP` (redundant beside `GRAVITY SNARE`) and `SK_F_FLURRY_LASH` (redundant multi-hit beside `CHAIN VORTEX`). **8 skills remain.**
> - `FAM_SHIELD`: Cut `SK_S_CRUSH_PRESS` (redundant slam beside `BASTION SLAM` & `FORTRESS DROP`) and `SK_S_AIR_RAM` (merged aerial carry into `BULL CHARGE` as `BOTH`). **8 skills remain.**

---

### Family 1: `FAM_UNARMED` (7 Farmable Skills — Shared by **KAI** & **KURO**)

| # | Skill ID | Name | Context | Default Slot | Chi | Outcome | Poise | Mechanical Identity & Character Flavor (`KAI` vs `KURO`) |
|---:|---|---|---|---|---:|---|---:|---|
| 1 | `SK_U_BLITZ` | **IRON BLITZ** | `GROUND` | `ffJ` | 20 | `6-HIT CHI+ STUN` | 28 | Fast **`62px` hyper 6-hit rush** that **refunds `+30 CHI` on hit**, ends in standing `STUN`, and skill-cancels. **KAI:** 6-punch boxing blitz; **KURO:** violet-claw shred rush. |
| 2 | `SK_U_METEOR_DROP` | **METEOR HEEL** | `AIR_ONLY` | `dfK` | 24 | `CRATER BOUNCE` | 42 | Supersonic diagonal air-to-ground dive slam erupting a **`96px` full-lane (`dy <= 34`) shockwave bounce**. **KAI:** golden axe-heel meteor; **KURO:** violet-flame double-claw crater. |
| 3 | `SK_U_SHADOW_STEP` | **PHANTOM STEP** | `BOTH` | `dfK` | 18 | `BLINK + 2X CRIT` | 16 | Instant **`110–150px` ninja blink** snapping cleanly *behind* the nearest enemy + **`38f` Backstab buff** (`2× dmg + instant STUN` on next hit). **KAI:** martial slip-blink; **KURO:** violet afterimage vanish. |
| 4 | `SK_U_SHATTER_PALM` | **SHATTER PALM** | `GROUND` | `duK` | 30 | `REFLECT + DIZZY` | 65 | Explosive armored palm that **REFLECTS enemy projectiles back at `2.5×` dmg** & shatters `GUARD` into a **`95f` dizzy stun**. **KAI:** golden shock-palm; **KURO:** violet cursed palm burst. |
| 5 | `SK_U_GALE_SLIDE` | **GALE SLIDE** | `GROUND` | `ffK` | 18 | `115PX SWEEP` | 22 | **`115px` low-profile under-slide** (`evade_high` ducks swings & fireballs), **slides THROUGH enemies**, and **trips them flat in place** (zero knockback away). **KAI:** shin-slide; **KURO:** crouched claw-skid. |
| 6 | `SK_U_AIR_BARRAGE` | **SKY REND** | `AIR_ONLY` | `ffJ` | 24 | `5-HIT MAGNET` | 26 | Freezes mid-air gravity and **magnet-pulls airborne foes into a 5-hit claw blender**, directly cancellable into `Meteor Heel`. **KAI:** mid-air snap kicks; **KURO:** wild violet air-claws. |
| 7 | `SK_U_EARTH_STOMP` | **EARTH STOMP** | `GROUND` | `duJ` | 32 | `360° QUAKE OTG` | 48 | Heavy armored foot stomp sending a symmetric **`120px` full-street (`dy <= 48`) 360° seismic ring** hitting behind, above/below & **downed foes (OTG)**. **KAI:** temple seismic stomp; **KURO:** violet flame-ring eruption underfoot. |

---

### Family 2: `FAM_1H_BLADE` (8 Farmable Skills — Shared by **SHION** & **ALDRIC**)

| # | Skill ID | Name | Context | Default Slot | Chi | Outcome | Poise | Mechanical Identity & Character Flavor (`SHION` vs `ALDRIC`) |
|---:|---|---|---|---|---:|---|---:|---|
| 1 | `SK_B_RISING_FANG` | **RISING FANG** | `GROUND` | `duJ` | 24 | `LAUNCH` | 34 | Sweeping upward diagonal slash launching foes high (`z +32px`) to set up `AIR_ONLY` skills. **SHION:** fluid low-to-high snow-draw; **ALDRIC:** heavy rising broadsword cut. |
| 2 | `SK_B_CRESCENT_WAVE` | **MOON CRESCENT** | `GROUND` | `dfJ` | 26 | `PROJECTILE` | 22 | Fires a tall vertical blade crescent (`96px` range). **SHION:** icy-cyan crescent wind slash; **ALDRIC:** golden vertical sword beam. |
| 3 | `SK_B_GUARD_BREAKER` | **SQUARE OFF** | `GROUND` | `ffK` | 30 | `GUARD_BREAK` | 68 | Armored step-in heavy cleave built to crack shielding Elites/Bosses. **SHION:** two-handed downward iai sever; **ALDRIC:** classic Dark Souls *Square Off* lunge. |
| 4 | `SK_B_REPEATING_THRUST` | **NEEDLE BARRAGE** | `GROUND` | `dfK` | 26 | `MULTI_HIT` (4-hit) | 32 | Rapid advancing 4-poke skewer locking targets in hitstun. **SHION:** blur of precision katana thrusts; **ALDRIC:** relentless armored half-swording jabs. |
| 5 | `SK_B_BACKSTEP_SLASH` | **MIST RETREAT** | `GROUND` | `duK` | 20 | `EVADE` + Counter | 24 | Instant `8f` invuln backstep hop immediately followed by a long-reach counter slash. **SHION:** drifting petal fade-cut; **ALDRIC:** shield-hand feint into riposte. |
| 6 | `SK_B_HELM_SPLITTER` | **HELM SPLITTER** | `AIR_ONLY` | `dfK` | 28 | `KNOCKDOWN` (Bounce) | 50 | Plunging vertical overhead sword drop from mid-air that bounces enemies off the pavement. **SHION:** falling lotus vertical cleave; **ALDRIC:** thunderous knight plunge. |
| 7 | `SK_B_WHIRL_DRAW` | **PETAL WHIRL** | `GROUND` | `ffK` | 28 | `KNOCKDOWN` (360°) | 36 | Tight 360° spinning slash clearing surround crowds on both sides. **SHION:** spinning snow-blossom circle; **ALDRIC:** wide two-handed steel whirlwind. |
| 8 | `SK_B_AIR_DASH_CUT` | **SKY SWALLOW** | `AIR_ONLY` | `ffJ` | 22 | `STUN` (Air-Dash) | 24 | Horizontal mid-air dash slash (`48px` air carry) for extending aerial combos or crossing over bosses. **SHION:** weightless horizontal air-iai; **ALDRIC:** armored flying shoulder-slash. |

---

### Family 3: `FAM_2H_HEAVY` (8 Farmable Skills — **GORR**)

| # | Skill ID | Name | Context | Default Slot | Chi | Outcome | Poise | Mechanical Identity |
|---:|---|---|---|---|---:|---|---:|---|
| 1 | `SK_H_SHOULDER_CLEAVE` | **IRON RAM** | `GROUND` | `ffJ` | 24 | `STUN` (Armored) | 40 | Full hyper-armor shoulder barge into heavy horizontal swing. |
| 2 | `SK_H_GOLF_LAUNCH` | **SKY BREAKER** | `GROUND` | `duJ` | 28 | `LAUNCH` | 52 | Low sweeping upward golf-swing sending even Elites flying skyward. |
| 3 | `SK_H_SEISMIC_WAVE` | **FAULT LINE** | `GROUND` | `dfJ` | 30 | `PROJECTILE` (Ground) | 45 | Overhead smash sending a rolling line of 3 erupting stone spikes (`90px`). |
| 4 | `SK_H_LIONS_CLAW` | **COLOSSUS FLIP** | `GROUND` | `ffK` | 36 | `KNOCKDOWN` (Pancake) | 75 | Unstoppable armored front-flip somersault hammer pancake slam. |
| 5 | `SK_H_WARCRY_ROAR` | **TITAN ROAR** | `GROUND` | `duK` | 26 | `GUARD_BREAK` + Buff | 55 | Point-blank 360° shockwave roar shattering guards + granting `180f` extra poise armor. |
| 6 | `SK_H_METEOR_ANVIL` | **ANVIL DROP** | `AIR_ONLY` | `dfK` | 30 | `KNOCKDOWN` (Crater) | 65 | Heavy straight-down mid-air hammer crash with wide shockwave ring. |
| 7 | `SK_H_HOOK_DRAG` | **SKULL HOOK** | `GROUND` | `dfK` | 22 | `PULL` + Stun | 36 | Long-reach reverse drag that yanks mid-range foes right into point-blank smash range. |
| 8 | `SK_H_CYCLONE_SWING` | **IRON MILL** | `GROUND` | `ffK` | 34 | `MULTI_HIT` (360°) | 48 | 2-rotation heavy armored hurricane swing sending crowds flying outward. |

---

### Family 4: `FAM_POLEARM` (8 Farmable Skills — **JIN**)

| # | Skill ID | Name | Context | Default Slot | Chi | Outcome | Poise | Mechanical Identity |
|---:|---|---|---|---|---:|---|---:|---|
| 1 | `SK_P_SKY_VAULT` | **CLOUD LEAP** | `GROUND` | `duJ` | 20 | `LAUNCH` + Air-Rise | 30 | Vertical staff springboard launch sending both Jin and the enemy high into the air for `AIR_ONLY` combos. |
| 2 | `SK_P_LONG_SKEWER` | **DRAGON THRUST** | `GROUND` | `dfJ` | 24 | `STUN` (Long Reach) | 34 | `66px` sweet-spot maximum-range piercing thrust with bonus tip damage. |
| 3 | `SK_P_HELI_SWEEP` | **LOTUS WHIRL** | `GROUND` | `ffK` | 26 | `MULTI_HIT` (360°) | 32 | Rapid overhead-to-low 360° staff spin clearing crowds on both flanks. |
| 4 | `SK_P_AIR_HELI` | **SKY PROPELLER** | `AIR_ONLY` | `duJ` | 24 | `MULTI_HIT` (Hover) | 26 | Spins staff overhead in mid-air to hover `18f`, shredding enemies directly below/beside. |
| 5 | `SK_P_METEOR_POLE` | **HEAVEN DIVE** | `AIR_ONLY` | `dfK` | 28 | `KNOCKDOWN` (AoE) | 48 | Steep angled staff meteor dive from high altitude into a ground shockwave. |
| 6 | `SK_P_CORKSCREW` | **GALE DRILL** | `BOTH` | `ffJ` | 28 | `MULTI_HIT` (4-hit) | 36 | Advancing spinning corkscrew drill that carries enemies forward (`works ground & air!`). |
| 7 | `SK_P_DEFLECT_SPIN` | **WIND WALL** | `GROUND` | `duK` | 22 | `GUARD_BREAK` + Deflect | 30 | Rapid front baton-wheel that **destroys incoming projectiles** and knocks back attackers. |
| 8 | `SK_P_SWEEP_TRIP` | **LOW REED** | `GROUND` | `dfK` | 18 | `KNOCKDOWN` (Trip) | 24 | Wide `58px` ankle-level sweep tripping every grounded enemy in front. |

---

### Family 5: `FAM_FLEXIBLE` (8 Farmable Skills — **VERA**)

| # | Skill ID | Name | Context | Default Slot | Chi | Outcome | Poise | Mechanical Identity |
|---:|---|---|---|---|---:|---|---:|---|
| 1 | `SK_F_SNARE_YANK` | **CHAIN SNARE** | `GROUND` | `ffJ` | 20 | `PULL` + Stun | 26 | `74px` horizontal chain lash that hooks and yanks distant enemies right in front of Vera. |
| 2 | `SK_F_SKY_LASH` | **VIPER RISE** | `GROUND` | `duJ` | 22 | `LAUNCH` | 30 | Diagonal upward cracking whip snap anti-air that pops enemies high. |
| 3 | `SK_F_CRACK_WAVE` | **SONIC CRACK** | `GROUND` | `dfJ` | 26 | `GUARD_BREAK` (Tip) | 52 | Precision `78px` whip crack whose sweet-spot tip explodes in a guard-breaking sonic pop. |
| 4 | `SK_F_CYCLONE_SNAP` | **CHAIN VORTEX** | `GROUND` | `ffK` | 30 | `MULTI_HIT` (360°) | 34 | Wide `56px`-radius 3-tick 360° spinning chain storm holding crowds at bay. |
| 5 | `SK_F_GROUND_BIND` | **ANKLE BIND** | `GROUND` | `dfK` | 24 | `KNOCKDOWN` (Trip) | 28 | Low ground-hugging serpentine lash that trips and slows enemies across `70px`. |
| 6 | `SK_F_BACKFLIP_LASH` | **SERPENT FADE** | `GROUND` | `duK` | 22 | `EVADE` + Lash | 20 | `10f` invuln acrobat backflip while snapping a defensive whip arc forward. |
| 7 | `SK_F_AIR_SLAM` | **GRAVITY SNARE** | `AIR_ONLY` | `dfK` | 28 | `KNOCKDOWN` (Slam) | 44 | Hooks a grounded or airborne target from mid-air and slams them hard into the street. |
| 8 | `SK_F_SPARK_DROP` | **CINDER SNAP** | `BOTH` | `ffJ` | 30 | `PROJECTILE` (AoE) | 38 | Flicks an incendiary spark along the chain that detonates in a delayed `40px` blast at tip range. |

---

### Family 6: `FAM_SHIELD` (8 Farmable Skills — **BROM**)

| # | Skill ID | Name | Context | Default Slot | Chi | Outcome | Poise | Mechanical Identity |
|---:|---|---|---|---|---:|---|---:|---|
| 1 | `SK_S_BULL_CHARGE` | **BULL CHARGE** | `BOTH` | `ffJ` | 24 | `KNOCKDOWN` (Ram) | 48 | Full frontal hyper-armor `72px` battering-ram charge (works grounded & mid-air!). |
| 2 | `SK_S_RIM_LAUNCH` | **AEGIS UPPER** | `GROUND` | `duJ` | 24 | `LAUNCH` | 42 | Armored upward shield-rim scoop launching foes overhead. |
| 3 | `SK_S_SHOCK_SLAM` | **BASTION SLAM** | `GROUND` | `dfJ` | 28 | `GUARD_BREAK` (AoE) | 64 | Slams greatshield flat into the pavement, sending a `52px` frontal shockwave. |
| 4 | `SK_S_FORTRESS_ROAR` | **IRON VOW** | `GROUND` | `duK` | 26 | `GUARD_BREAK` + Buff | 40 | Clangs shield with gauntlet for a shockwave stun + `180f` super-armor buff. |
| 5 | `SK_S_SHIELD_THROW` | **AEGIS DISC** | `GROUND` | `dfK` | 28 | `PROJECTILE` (Return) | 34 | Hurls spinning greatshield `96px` forward and catches it on the return (hits twice!). |
| 6 | `SK_S_AIR_METEOR` | **FORTRESS DROP** | `AIR_ONLY` | `dfK` | 28 | `KNOCKDOWN` (Crater) | 62 | Mid-air shield-first cannonball slam flattening everything in a `48px` circle. |
| 7 | `SK_S_SPIN_WALL` | **IRON CAROUSEL** | `GROUND` | `ffK` | 30 | `MULTI_HIT` (360°) | 44 | Armored 360° spinning shield sweep knocking surround mobs away cleanly. |
| 8 | `SK_S_COUNTER_BASH` | **REPRISAL BASH** | `GROUND` | `duK` | 22 | `STUN` (Counter) | 55 | `14f` armored brace stance; absorbing any hit triggers an instant double-damage shield bash. |

---

## Summary
- **12 Character-Specific Signature Skills** (3 each for **KAI**, **KURO**, **SHION**, **ALDRIC** — expanding to all 8 fighters as each family is built).
- **47 Zero-Overlap Per-Family Skills** (`7` for `FAM_UNARMED`, `8` each for the other 5 families), audited to eliminate every duplicate role.
- **Total Active Pool:** **59 strictly distinct skills** — every single character in `FAM_UNARMED` and `FAM_1H_BLADE` has **10–11 completely distinct equippable skills** (3 exclusive signatures + 7–8 family scrolls) across 6 motion slots (`ffJ`, `duJ`, `dfJ`, `ffK`, `duK`, `dfK`).
