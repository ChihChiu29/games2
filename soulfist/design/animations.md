# SOUL FIST — Master Animation Manifest (`design/animations.md`)

> **Authoritative Production List:** Every single animation required for the Skill-Driven Beat-'Em-Up Engine across all **6 Weapon Families** (R1/R2/Air/L2 + Family Skills) and **Universal Skills**.
> - **Total Animations:** **77** (`261` baked `40 px` sprite frames)
> - **Storage Format:** One standalone JSON file per animation at `soulfist/assets_src/anims/<anim_id>.json`
> - **Mandatory Scale Contract ([`docs/pose_design.md`](../docs/pose_design.md)):**
>   - Every grounded pose MUST have exact canvas height **`40 px`** (feet touching `y = 37..39`, matching `SPR_HERO_IDLE` `28×40`).
>   - Overhead vertical-reach poses may use **`46 px`** height (extra `6 px` headroom above head; feet at `y = 43..45`).
>   - Crouched/slide poses MUST keep full **`40 px`** height with transparent headroom above the crouched head.
>   - Head (~9×9 px), torso (~14 px wide), and limb thickness MUST match `SPR_HERO_IDLE` (±1 px).
>   - 4-shade palette only: `.` (transparent), `K` (`SH_INK` 1px outer outline), `T` (`SH_TEAL`), `M` (`SH_MINT`), `P` (`SH_PALE` rim/blade gleam).
> - **Automated Validation:** Every completed animation MUST pass `python3 soulfist/scripts/validate_anim.py soulfist/assets_src/anims/<anim_id>.json` and be visually checked in `/test_anim.html`.

---

## 0. Animation File Schema (`soulfist/assets_src/anims/<anim_id>.json`)

```json
{
  "anim_id": "1h_slash_1",
  "family": "FAM_1H_BLADE",
  "category": "R1",
  "hit_outcome": "STUN",
  "poise_dmg": 18,
  "base_dmg": 12,
  "hitstop": 3,
  "hitbox": { "x": 10, "y": -32, "w": 32, "h": 24 },
  "frames": [
    {
      "sprite_id": "ANIM_1H_SLASH_1_F0",
      "phase": "PHASE_STARTUP",
      "base_frames": 4,
      "step_vx": 0.5,
      "step_vz": 0.0,
      "hyper_armor": 0,
      "w": 40,
      "h": 40,
      "rows": [ "... 40 strings of length 40 using .KTMP ..." ]
    }
  ]
}
```

---

## 1. `FAM_1H_BLADE` (14 Animations — **Phase 1 Priority**)

| # | Status | `anim_id` | Cat | Frames (Phases: `S`tartup / `A`ctive / `L`ock / `C`ancel) | Canvas | Hit Outcome | Notes |
|---:|:---:|---|---|---|---:|---|---|
| 1 | `[x]` | `1h_slash_1` | R1-1 | 3f: `S(4f) → A(3f, +1.5vx) → C(5f)` | 44×40 | Stun | Crisp horizontal right-to-left slash; bright `P` arc smear on A |
| 2 | `[x]` | `1h_slash_2` | R1-2 | 3f: `S(4f) → A(3f, +1.5vx) → C(5f)` | 44×40 | Stun | Backhand diagonal rising cut; distinct 1–2 rhythm silhouette |
| 3 | `[x]` | `1h_overhead_kd` | R1-3 | 4f: `S(6f) → A(3f, +2.0vx) → L(5f) → C(4f)` | 46×46 | Knockdown | Longsword finisher: raised overhead chop slamming enemy to floor |
| 4 | `[x]` | `1h_pierce_push` | R1-3 | 4f: `S(5f) → A(3f, +2.5vx) → L(4f) → C(4f)` | 50×40 | Pushback | Katana/Estoc finisher: extended level skewer lunge |
| 5 | `[x]` | `1h_heavy_cleave` | R1-3 | 4f: `S(8f) → A(4f, +2.0vx) → L(6f) → C(4f)` | 52×40 | Wide KD | Odachi finisher: sweeping crowd-clearing heavy arc |
| 6 | `[x]` | `1h_step_thrust` | R2 | 4f: `S(7f, -0.5vx) → A(4f, +3.5vx) → L(5f) → C(4f)` | 52×40 | Guard-Pierce | Longsword/Estoc R2: coiled step-back into deep lunging skewer |
| 7 | `[x]` | `1h_draw_chop` | R2 | 4f: `S(8f) → A(3f, +2.0vx) → L(6f) → C(4f)` | 46×46 | Poise-Break KD | Katana/Odachi R2: two-hand overhead draw-chop |
| 8 | `[ ]` | `1h_air_slash` | Air | 3f: `S(3f) → A(4f, +1.0vx) → C(5f)` | 44×40 | Air Stun/KD | Diagonal downward air slash during jump (`L+J`) |
| 9 | `[ ]` | `1h_l2_square_off` | L2 | 4f: `S(8f, brace) → A(4f, +4.0vx, HA40) → L(5f) → C(4f)` | 52×40 | Guard-Break | Longsword L2: low ready stance → explosive forward slash |
| 10 | `[ ]` | `1h_l2_unsheathe` | L2 | 4f: `S(7f, crouch) → A(3f, +3.5vx, HA30) → L(5f) → C(4f)` | 54×40 | High Stun | Katana L2: hip-sheathed crouch → blinding wide flash arc |
| 11 | `[ ]` | `1h_l2_dragon_sever` | L2 | 4f: `S(9f) → A(4f, +2.0vx, HA50) → L(6f) → C(5f)` | 52×46 | Launch | Odachi L2: towering vertical wave-cleave launching targets |
| 12 | `[ ]` | `1h_l2_repeating_thrust` | L2 | 4f: `S(5f) → A1(3f,+2vx) → A2(3f,+2vx) → C(5f)` | 52×40 | Multi-Stun | Estoc L2: rapid multi-hit needle skewer barrage |
| 13 | `[x]` | `1h_iai_flash` | ffJ | 4f: `S(6f, low crouch) → A(5f, +6.0vx, pass-through) → L(4f) → C(4f)` | 50×40 | **Pass-Through Stun** | Family `ffJ`: crouched sheath → lightning side-blade sprint → rear stun! |
| 14 | `[ ]` | `1h_crescent_draw` | dfJ | 3f: `S(5f) → A(4f, +1.5vx, +2vz) → C(5f)` | 44×46 | Launch | Family `dfJ`: quick upward crescent draw launching enemy for air combo |

---

## 2. `FAM_2H_HEAVY` (12 Animations — **Phase 1 Priority**)

| # | Status | `anim_id` | Cat | Frames (`S` / `A` / `L` / `C`) | Canvas | Hit Outcome | Notes |
|---:|:---:|---|---|---|---:|---|---|
| 15 | `[x]` | `2h_wide_sweep_1` | R1-1 | 4f: `S(8f) → A(3f, +1.5vx, HA30) → L(6f) → C(4f)` | 52×40 | Heavy Stun | Heavy horizontal two-hand sweep; big `P` smear |
| 16 | `[x]` | `2h_backhand_2` | R1-2 | 4f: `S(7f) → A(3f, +1.5vx, HA30) → L(6f) → C(4f)` | 52×40 | Heavy Stun | Reverse two-hand backswing across torso |
| 17 | `[x]` | `2h_overhead_crush` | R1-3 | 4f: `S(10f) → A(3f, +2.0vx, HA50) → L(7f) → C(5f)` | 50×46 | Pancake KD | Colossal overhead slam burying target into belt |
| 18 | `[x]` | `2h_skewer_thrust` | R2 | 4f: `S(9f) → A(4f, +3.5vx, HA55) → L(7f) → C(4f)` | 56×40 | Far Knockback | Claymore R2: two-hand lunging greatsword skewer |
| 19 | `[x]` | `2h_hook_crack` | R2 | 4f: `S(9f) → A(4f, +1.5vx, HA60) → L(7f) → C(4f)` | 50×40 | Guard-Break | Great Axe R2: downward hook-cleave shattering guards |
| 20 | `[x]` | `2h_seismic_pancake` | R2 | 4f: `S(11f) → A(4f, +1.0vx, HA65) → L(8f) → C(5f)` | 52×46 | AoE Pancake | War Hammer R2: seismic ground-shatter slam with shockwave |
| 21 | `[ ]` | `2h_air_plunge` | Air | 3f: `S(4f) → A(5f, -3.5vz, HA40) → L(5f)` | 48×46 | Plunge KD | Steep aerial plunging cleave (`L+J`) |
| 22 | `[ ]` | `2h_l2_lions_claw` | L2 | 4f: `S(7f, hop) → A1(5f, flip) → A2(4f, slam, HA80) → L(7f)` | 52×46 | Pancake KD | Claymore L2: armored front-flip somersault crush |
| 23 | `[ ]` | `2h_l2_warcry_guillotine` | L2 | 4f: `S(9f, roar, HA80) → A(4f, +2.5vx, HA80) → L(8f) → C(4f)` | 52×46 | Poise-Break KD | Great Axe L2: battle roar into executioner guillotine |
| 24 | `[ ]` | `2h_l2_earthshaker` | L2 | 4f: `S(10f, HA85) → A1(4f, slam) → A2(4f, rip-up) → L(7f)` | 54×46 | 360° Launch | War Hammer L2: slam hammer into earth → erupt 360° boulders |
| 25 | `[ ]` | `2h_shoulder_cleave` | ffJ | 4f: `S(6f, HA70) → A1(4f, +4.0vx barge) → A2(3f, cleave) → L(6f)` | 52×40 | Knockdown | Family `ffJ`: armored shoulder barge into crushing slam |
| 26 | `[ ]` | `2h_golf_launch` | dfJ | 4f: `S(8f, low) → A(4f, +2.0vx, HA55) → L(6f) → C(4f)` | 50×46 | High Launch | Family `dfJ`: low upward golf-swing sending enemies skyward |

---

## 3. `FAM_UNARMED` (11 Animations — Phase 2)

| # | Status | `anim_id` | Cat | Frames (`S` / `A` / `L` / `C`) | Canvas | Hit Outcome | Notes |
|---:|:---:|---|---|---|---:|---|---|
| 27 | `[x]` | `unarmed_jab_1` | R1-1 | 3f: `S(3f) → A(3f, +1.0vx) → C(4f)` | 38×40 | Stun | Snappy *Double Dragon* lead jab |
| 28 | `[x]` | `unarmed_cross_2` | R1-2 | 3f: `S(3f) → A(3f, +1.2vx) → C(4f)` | 40×40 | Stun | Rotating rear cross punch |
| 29 | `[x]` | `unarmed_uppercut` | R1-3 | 3f: `S(5f) → A(4f, +1.0vx) → C(5f)` | 36×46 | Launch | Rising fist uppercut launcher |
| 30 | `[x]` | `unarmed_claw_flurry` | R1-3 | 4f: `S(3f) → A1(3f) → A2(3f) → C(4f)` | 42×40 | Multi-Stun | Claws finisher: rapid X-cross twin-talon slash |
| 31 | `[x]` | `unarmed_kick_shove` | R2 | 3f: `S(5f) → A(4f, +1.5vx) → C(5f)` | 42×40 | Pushback | Fists R2: heavy side-thrust martial kick |
| 32 | `[x]` | `unarmed_claw_xrend` | R2 | 4f: `S(6f) → A(4f, +2.5vx) → L(5f) → C(4f)` | 44×40 | 2× Riposte | Claws R2: savage cross-claw rend (2× vs stunned) |
| 33 | `[ ]` | `unarmed_air_kick` | Air | 2f: `A(6f, +1.5vx) → C(4f)` | 42×40 | Air KD | Classic *Double Dragon* flying jump kick |
| 34 | `[ ]` | `unarmed_l2_perseverance` | L2 | 3f: `S(5f, HA90) → A(5f, roar-ring) → C(4f)` | 40×40 | 360° Stun | Fists L2: iron-stance Chi burst + hyper-armor buff |
| 35 | `[ ]` | `unarmed_l2_feral_flurry` | L2 | 4f: `S(4f) → A1(3f,+2.5vx) → A2(3f,+2.5vx) → C(5f)` | 44×40 | Multi-KD | Claws L2: ferocious advancing 5-hit talon barrage |
| 36 | `[ ]` | `unarmed_iron_blitz` | ffJ | 3f: `S(4f, HA50) → A(6f, +4.5vx) → L(5f)` | 44×40 | Heavy Stun | Family `ffJ`: armored shoulder tackle stopping on hit |
| 37 | `[ ]` | `unarmed_hurricane_kick` | dfJ | 4f: `S(4f) → A1(4f) → A2(4f) → C(5f)` | 44×40 | 360° Multi-KD | Family `dfJ`: steerable 360° spinning kick tornado |

---

## 4. `FAM_POLEARM` (12 Animations — Phase 2)

| # | Status | `anim_id` | Cat | Frames (`S` / `A` / `L` / `C`) | Canvas | Hit Outcome | Notes |
|---:|:---:|---|---|---|---:|---|---|
| 38 | `[x]` | `pole_poke_1` | R1-1 | 3f: `S(4f) → A(3f, +1.0vx) → C(5f)` | 56×40 | Stun | Long-reach horizontal polearm jab |
| 39 | `[x]` | `pole_shaft_2` | R1-2 | 3f: `S(4f) → A(3f, +1.0vx) → C(5f)` | 54×40 | Stun | Diagonal sweeping shaft/blade whack |
| 40 | `[x]` | `pole_spin_finish` | R1-3 | 4f: `S(5f) → A(4f, +1.5vx) → L(5f) → C(4f)` | 56×40 | Knockback | Full-extension twirling finisher |
| 41 | `[x]` | `pole_whirlwind_360` | R2 | 4f: `S(6f) → A1(3f) → A2(3f) → C(5f)` | 58×40 | 360° KD | Iron Bo R2: 360° horizontal staff spin |
| 42 | `[x]` | `pole_wide_cleave` | R2 | 4f: `S(8f) → A(4f, +2.0vx, HA35) → L(6f) → C(4f)` | 58×40 | Wide KD | Halberd R2: delayed heavy glaive arc |
| 43 | `[x]` | `pole_corkscrew` | R2 | 4f: `S(5f) → A1(4f,+3vx) → A2(4f,+2vx) → C(5f)` | 56×40 | Multi-Push | Twinblade R2: advancing spinning drill thrust |
| 44 | `[ ]` | `pole_air_dive` | Air | 3f: `S(3f) → A(5f, +2vx, -2.5vz) → C(4f)` | 54×40 | Air KD | Diagonal downward diving spear/staff thrust |
| 45 | `[ ]` | `pole_l2_vault_slam` | L2 | 4f: `S(5f, plant) → A1(5f, vault) → A2(4f, slam) → L(6f)` | 54×46 | AoE KD | Iron Bo L2: pole-vault leap into crater slam |
| 46 | `[ ]` | `pole_l2_phantom_glaive` | L2 | 4f: `S(6f) → A1(4f,+3.5vx) → A2(4f,sweep) → L(6f)` | 58×40 | Wide Launch | Halberd L2: phantom lunge thrust + sweeping upper cleave |
| 47 | `[ ]` | `pole_l2_tornado` | L2 | 4f: `S(5f) → A1(4f) → A2(4f) → C(5f)` | 58×40 | 360° Multi-KD | Twinblade L2: double-ended cyclone shredder |
| 48 | `[ ]` | `pole_vault_strike` | ffJ | 4f: `S(4f) → A1(5f, +4vx, evade_high) → A2(4f, smash) → L(5f)` | 54×46 | Knockdown | Family `ffJ`: vault over low attacks into diving smash |
| 49 | `[ ]` | `pole_heli_sweep` | dfJ | 4f: `S(5f) → A1(4f, 360°) → A2(4f, 360°) → C(5f)` | 58×40 | 360° Pushback | Family `dfJ`: massive 360° surround polearm clear |

---

## 5. `FAM_FLEXIBLE` (12 Animations — Phase 2)

| # | Status | `anim_id` | Cat | Frames (`S` / `A` / `L` / `C`) | Canvas | Hit Outcome | Notes |
|---:|:---:|---|---|---|---:|---|---|
| 50 | `[x]` | `flex_lash_1` | R1-1 | 3f: `S(5f) → A(4f) → C(5f)` | 60×40 | Stun | Extended horizontal whip crack / curved ring slash |
| 51 | `[x]` | `flex_snap_2` | R1-2 | 3f: `S(4f) → A(4f) → C(5f)` | 58×40 | Stun | Reverse flick-back lash |
| 52 | `[x]` | `flex_yank_pull` | R1-3 | 4f: `S(5f) → A(4f, yank) → L(5f) → C(4f)` | 62×40 | **Pull In** | Whip/Chakram finisher: snags target and yanks inward |
| 53 | `[x]` | `flex_bomb_lob` | R1-1 | 3f: `S(6f) → A(4f, spawn) → C(6f)` | 40×46 | Explosive AoE | Fire Gourd R1: high parabolic pyro-gourd toss |
| 54 | `[x]` | `flex_overhead_snap` | R2 | 4f: `S(7f) → A(4f) → L(6f) → C(4f)` | 64×46 | Far KD | Chain Whip R2: 68px overhead crack-down |
| 55 | `[x]` | `flex_boomerang` | R2 | 3f: `S(5f) → A(4f, throw) → C(5f)` | 44×40 | 2× Boomerang | Chakram R2: spinning returning-blade toss |
| 56 | `[x]` | `flex_bomb_roll` | R2 | 3f: `S(5f, crouch) → A(4f, roll) → C(5f)` | 40×40 | Delayed AoE | Fire Gourd R2: bowling-style floor roll bomb |
| 57 | `[ ]` | `flex_air_lash` | Air | 3f: `S(3f) → A(4f) → C(5f)` | 56×40 | Air Stun | Diagonal downward whip/ring/gourd air attack |
| 58 | `[ ]` | `flex_l2_chain_storm` | L2 | 4f: `S(6f) → A1(4f,360°) → A2(4f,360°) → L(5f)` | 60×40 | 360° Multi-KD | Chain Whip L2: whirling 3-tick chain vortex |
| 59 | `[ ]` | `flex_l2_orbit_rings` | L2 | 3f: `S(6f) → A(5f, spawn 3 rings) → C(5f)` | 44×40 | Orbit Shred | Chakram L2: releases 3 orbiting chakram blades |
| 60 | `[ ]` | `flex_l2_chaos_storm` | L2 | 4f: `S(7f) → A1(4f) → A2(4f, 3× lob) → L(6f)` | 44×46 | Carpet AoE | Fire Gourd L2: triple pyro-gourd carpet bombardment |
| 61 | `[ ]` | `flex_snare_yank` | ffJ | 4f: `S(5f) → A(5f, 72px pull) → L(4f) → C(4f)` | 64×40 | **Long Pull** | Family `ffJ`: snags distant archer/elite straight into stun |
| 62 | `[ ]` | `flex_cyclone_snap` | dfJ | 4f: `S(5f) → A1(4f) → A2(4f) → C(5f)` | 58×40 | 360° Pushback | Family `dfJ`: 360° lash/ring surround knockback |

---

## 6. `FAM_SHIELD` (7 Animations — Phase 2)

| # | Status | `anim_id` | Cat | Frames (`S` / `A` / `L` / `C`) | Canvas | Hit Outcome | Notes |
|---:|:---:|---|---|---|---:|---|---|
| 63 | `[x]` | `shd_bash_1` | R1-1 | 3f: `S(4f, HA40) → A(3f, +1.5vx, HA60) → C(5f)` | 40×40 | Stun | Snappy armored shield-face bash |
| 64 | `[x]` | `shd_rim_upper_2` | R1-2 | 3f: `S(4f, HA40) → A(3f, +1.5vx, HA60) → C(5f)` | 40×46 | Launch/Stun | Upward shield-rim uppercut |
| 65 | `[x]` | `shd_charge` | R2 | 4f: `S(6f, HA70) → A(6f, +4.0vx, HA80) → L(5f) → C(4f)` | 42×40 | Knockdown | Armored forward shield ram |
| 66 | `[ ]` | `shd_air_drop` | Air | 3f: `S(3f) → A(5f, -3.5vz, HA60) → L(4f)` | 40×40 | Air Pancake | Shield-first body slam from mid-air |
| 67 | `[ ]` | `shd_l2_shield_crash` | L2 | 4f: `S(6f, HA95) → A1(6f,+5vx) → A2(4f,slam) → L(6f)` | 46×40 | Carry + KD | Unstoppable full-screen battering-ram crash |
| 68 | `[ ]` | `shd_bull_charge` | ffJ | 4f: `S(5f, HA90) → A(8f, +4.5vx, HA90) → L(5f) → C(4f)` | 44×40 | Carry + KD | Family `ffJ`: bull-charge carrying mobs across belt |
| 69 | `[ ]` | `shd_shock_slam` | dfJ | 4f: `S(7f, HA80) → A(4f, cone) → L(6f) → C(4f)` | 44×40 | Guard-Break | Family `dfJ`: rim-slam sending seismic cone |

---

## 7. `FAM_UNIVERSAL` (9 Animations — Spirit-Sheathe + 8 Universal Skills)

| # | Status | `anim_id` | Cat | Frames (`S` / `A` / `L` / `C`) | Canvas | Hit Outcome | Notes |
|---:|:---:|---|---|---|---:|---|---|
| 70 | `[ ]` | `uni_spirit_sheathe` | Core | 2f: `S(2f, Chi flash)` | 36×40 | None | 2-frame Chi burst dissolving weapon before any Universal Skill |
| 71 | `[ ]` | `uni_shadow_dash` | Uni | 3f: `S(2f) → A(8f, +5.5vx, invuln) → C(4f)` | 44×40 | Pass-Through | Afterimage sprint phasing through enemies |
| 72 | `[ ]` | `uni_gale_slide` | Uni | 3f: `S(3f) → A(8f, +4.0vx, evade_high) → C(5f)` | 46×40 | Low KD | Low floor slide (full `40 px` height w/ transparent headroom!) |
| 73 | `[ ]` | `uni_dragon_upper` | Uni | 3f: `S(3f, invuln) → A(6f, +4.5vz) → C(5f)` | 36×46 | High Launch | Rising dragon-fist anti-air uppercut |
| 74 | `[ ]` | `uni_meteor_drop` | Uni | 4f: `S(4f, hop) → A1(6f, -5vz) → A2(4f, crater) → L(6f)` | 44×46 | AoE KD | Straight-down fist plunge into shockwave ring |
| 75 | `[ ]` | `uni_chi_wave` | Uni | 3f: `S(5f) → A(4f, spawn) → C(5f)` | 40×40 | Projectile | Double-palm Chi wave release |
| 76 | `[ ]` | `uni_shatter_palm` | Uni | 3f: `S(4f) → A(4f, cone, HA20) → C(5f)` | 44×40 | Push + Reflect | Explosive forward palm cone deleting enemy projectiles |
| 77 | `[ ]` | `uni_lotus_sweep` | Uni | 3f: `S(3f) → A(6f, 360°) → C(5f)` | 46×40 | 360° Low KD | Low spinning leg sweep clearing surround |
| 78 | `[ ]` | `uni_earth_stomp` | Uni | 4f: `S(8f, HA60) → A(4f, 360° ring) → L(6f) → C(4f)` | 44×40 | 360° Launch | Heavy armored stomp launching grounded enemies |

---

## 8. Execution Order (One Animation at a Time)
1. **Batch 1 (Vertical Slice Core — `FAM_1H_BLADE`):** `1h_slash_1` → `1h_slash_2` → `1h_overhead_kd` → `1h_pierce_push` → `1h_iai_flash`
2. **Batch 2 (Vertical Slice Heavy — `FAM_2H_HEAVY`):** `2h_wide_sweep_1` → `2h_backhand_2` → `2h_overhead_crush` → `2h_seismic_pancake`
3. **Batch 3 (Universal Core):** `uni_spirit_sheathe` → `uni_shadow_dash` → `uni_gale_slide` → `uni_earth_stomp`
4. **Remaining Batches:** Complete remaining `FAM_1H_BLADE`, `FAM_2H_HEAVY`, `FAM_UNARMED`, `FAM_POLEARM`, `FAM_FLEXIBLE`, `FAM_SHIELD`, and `FAM_UNIVERSAL` entries in order, validating each via `validate_anim.py` and visually inspecting in `/test_anim.html`.
