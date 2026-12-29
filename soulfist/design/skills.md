# SOUL FIST — Three-Layer Skill Roster (`design/skills.md`)

> **Governing Principles:** [`principles/redesign.md`](../principles/redesign.md) & [`docs/pose_design.md`](../docs/pose_design.md).
> **Architecture:** Skills run through the **exact same unified `Skill / Move` engine** as weapon basic attacks (`PHASE_STARTUP` → `PHASE_ACTIVE` → `PHASE_LOCK` → `PHASE_CANCEL` + per-frame root motion + unified Poise Gauge).
> - **Layer 1 — Universal Skills (`FAM_UNIVERSAL`, 8 skills):** Always usable regardless of weapon via a **2-frame Chi Spirit-Sheathe** (`UNI_SPIRIT_SHEATHE`) into clean `40 px` unarmed martial art frames.
> - **Layer 2 — Weapon-Family Skills (12 skills, 2 per Family):** Equipable per Weapon Family on motion inputs (`→→J` / `↓→J`), giving strong incentive to collect and preserve specific weapon families.
> - **Layer 3 — Passive Skills (12 passives, 0 animation frames):** Build-defining synergies (6 Family-specific + 6 Universal).

---

## 1. Layer 1 — Universal Skills (`FAM_UNIVERSAL`, 8 Skills)

All Universal Skills cost `18–35 Chi`, execute at full `40 px` unarmed scale, and restore the equipped weapon on `PHASE_CANCEL` exit.

| # | Skill ID | Input | Chi | Hit Outcome | Poise Dmg | Hyper Armor | Role & Gameplay Feel |
|---:|---|---|---:|---|---:|---:|---|
| 1 | **`UNI_SHADOW_DASH`** | `→→J` | 18 | Pass-Through (no dmg / brief stun) | 10 | Invuln `8f` | Instant invulnerable phase-through behind enemies & bosses to escape corners. |
| 2 | **`UNI_GALE_SLIDE`** | `→→K` | 20 | Low Knockdown | 25 | `evade_high` | Ducks under projectiles & high punches; sweeps ankles for a fast knockdown. |
| 3 | **`UNI_DRAGON_UPPER`** | `↓↑J` | 25 | High Launch (Juggle) | 40 | Invuln `4f` | Rising uppercut anti-air & juggle starter; cancellable into `L+J` aerials. |
| 4 | **`UNI_METEOR_DROP`** | `↓↑K` | 30 | AoE Bounce KD | 55 | `45` (in air) | Vertical hop → straight-down plunge → landing shockwave ring. |
| 5 | **`UNI_CHI_WAVE`** | `↓→J` | 24 | Piercing Stun | 22 | `0` | Mid-range piercing crescent Chi projectile; snipes archers & keeps combo alive. |
| 6 | **`UNI_SHATTER_PALM`** | `↓→K` | 26 | Heavy Pushback | 35 | `20` | Short-range Chi cone that **deletes enemy projectiles** and shoves crowds back. |
| 7 | **`UNI_LOTUS_SWEEP`** | `↓↑L` | 28 | 360° Low KD | 35 | `25` | Instant stationary 360° surround-clear sweep hitting enemies behind your back. |
| 8 | **`UNI_EARTH_STOMP`** | `↓→L` | 35 | 360° Ground Launch | 70 | `60` | Slow telegraphed armored stomp; shatters Elite/Boss poise in a ground ring. |

---

## 2. Layer 2 — Weapon-Family Motion Skills (12 Skills, 2 per Family)

Equipped per-family in the player's Skill Loadout. Each skill only executes when holding a weapon from its matching `WeaponFamily`, and adds `2–3` baked `40 px` frames for **that 1 Family only**.

| # | Family | Skill ID | Input | Chi | Hit Outcome | Poise Dmg | Hyper Armor | Signature Gameplay Feel |
|---:|---|---|---|---:|---|---:|---:|---|
| 1 | `FAM_UNARMED` | **`UNARMED_IRON_BLITZ`** | `→→J` | 22 | Heavy Stun | 45 | `50` | Armored shoulder-tackle gap closer; stops on contact to start a clinch/combo. |
| 2 | `FAM_UNARMED` | **`UNARMED_HURRICANE_KICK`** | `↓→J` | 30 | 360° Multi-Stun + KD | 35 | `25` | Steerable 360° 3-tick spinning kick shredder; clears packs cleanly. |
| 3 | `FAM_1H_BLADE` | **`1H_IAI_FLASH`** | `→→J` | 28 | **Pass-Through Stun** | 50 | `30` | Low crouch sheath → lightning forward sprint with blade at side → instant stun-slice behind target! |
| 4 | `FAM_1H_BLADE` | **`1H_CRESCENT_DRAW`** | `↓→J` | 24 | Launch (Juggle) | 38 | `15` | Rapid upward diagonal draw-cut launching target for `1H_AIR_SLASH` follow-up. |
| 5 | `FAM_2H_HEAVY` | **`2H_SHOULDER_CLEAVE`** | `→→J` | 30 | Heavy Knockdown | 75 | `70` | Armored forward barge into crushing vertical slam; powers through mob jabs. |
| 6 | `FAM_2H_HEAVY` | **`2H_GOLF_LAUNCH`** | `↓→J` | 28 | High Far Launch | 65 | `55` | Low scoop uppercut swing that sends mobs and poise-broken elites flying. |
| 7 | `FAM_POLEARM` | **`POLE_VAULT_STRIKE`** | `→→J` | 26 | AoE Knockdown | 45 | `evade_high` | Plant pole → vault over low attacks/crowds → diving smash onto rear targets. |
| 8 | `FAM_POLEARM` | **`POLE_HELI_SWEEP`** | `↓→J` | 30 | 360° Knockback | 40 | `30` | Wide 360° spinning shaft/blade clear with massive `56 px` surround radius. |
| 9 | `FAM_FLEXIBLE` | **`FLEX_SNARE_YANK`** | `→→J` | 22 | **Pull + Stun** | 35 | `0` | Long `72 px` lash/chain toss that yanks a distant enemy straight into melee stun. |
| 10 | `FAM_FLEXIBLE` | **`FLEX_CYCLONE_SNAP`** | `↓→J` | 28 | 360° Pushback | 40 | `20` | Rapid 360° orbiting lash/ring burst pushing back surrounding attackers. |
| 11 | `FAM_SHIELD` | **`SHD_BULL_CHARGE`** | `→→J` | 28 | Carry + Knockdown | 65 | `90` | Unstoppable frontal armored sprint carrying mobs across the belt. |
| 12 | `FAM_SHIELD` | **`SHD_SHOCK_SLAM`** | `↓→J` | 32 | Guard-Break Stun | 85 | `80` | Slam shield rim into ground → directional seismic cone that shatters Elite guards. |

---

## 3. Layer 3 — Passive Skills (12 Passives, 0 Animation Frames)

Passives are permanently learned from scrolls/relics and equipped into 2–3 passive slots. Zero sprite art cost; pure mechanical build synergy.

### 3.1 Weapon-Family Passives (6)
| # | Passive ID | Target Family | Effect |
|---:|---|---|---|
| 1 | **`PAS_BLOODLETTER`** | `FAM_UNARMED` (Claws/Fists) | Restore `+2 HP` on every 3rd consecutive hit (`+4 HP` on Claws). |
| 2 | **`PAS_QUICK_DRAW`** | `FAM_1H_BLADE` | `-15%` `startup_pct` on all 1H Blade moves (`1H_IAI_FLASH` becomes lightning-fast). |
| 3 | **`PAS_CRUSHING_BLOWS`** | `FAM_2H_HEAVY` | `+30%` Poise damage and `+1f` hitstop on all 2H Heavy active hits. |
| 4 | **`PAS_SWEET_SPOT`** | `FAM_POLEARM` | Hits landing in the outer 40% of `reach_x` deal `+25%` DMG and `+2f` hitstop. |
| 5 | **`PAS_SNARE_MASTERY`** | `FAM_FLEXIBLE` | `+12 px` reach and `+10f` extra stun on yank/pull/boomerang hits. |
| 6 | **`PAS_BULWARK`** | `FAM_SHIELD` | `+40` active `hyper_armor` during all Shield startup & active frames. |

### 3.2 Universal Passives (6)
| # | Passive ID | Scope | Effect |
|---:|---|---|---|
| 7 | **`PAS_IRON_BODY`** | All | `+25` active `hyper_armor` during all `R2` and `L2` moves. |
| 8 | **`PAS_CHI_FLOW`** | All | `+2` bonus Chi on every landed `R1`/`R2` melee hit. |
| 9 | **`PAS_SECOND_WIND`** | All | Poise gauge begins regenerating after `1.5s` instead of `2.5s`. |
| 10 | **`PAS_SHATTER_EDGE`** | All Weapons | Final durability hit (`dur == 1`) deals `2.0×` DMG + 360° shard burst. |
| 11 | **`PAS_AIR_ACE`** | All | `+25%` aerial (`L+J`) damage and enables 1 air-to-skill cancel. |
| 12 | **`PAS_EXECUTIONER`** | All | `+35%` damage against `ST_STUNNED` (poise-broken) enemies & bosses. |
