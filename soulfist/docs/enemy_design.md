# SOUL FIST — Enemy Architecture, Hit Reactions & Combat Feel (`enemy_design.md`)

> **Target Engine:** `soulfist` (C99, 320×200 @ 60 FPS, **256-color NES-era palette banks** via `THEME_16C_DEMO` — 6 per-layer banks `UI`, `BG`, `HERO`, `ENEMY`, `BOSS`, `FIRE` — with 4-shade `SH_INK`/`SH_TEAL`/`SH_MINT`/`SH_PALE` per-sprite contrast & crisp 1px `SH_INK` outlines).
> **Goal:** Define how enemies MUST be built—movement pacing, sprites, state machine, hit-reaction ladder, hitstop vibration, poise/armor rules, attack telegraphs, 1v1/crowd spacing, and wakeup rules—so every punch, kick, and weapon swing delivers authentic ***Double Dragon* arcade 手感 (tactile impact)**.

---

## 1. Diagnosis: Why Enemy Hit Reactions Still Feel Weak

1. **Missing Reaction & Telegraph Sprites:** Non-hero enemies (`WILLIAMS`, `ROPER`, `LINDA`, `ABOBO`) only have 3 poses: `IDLE`, `ATK`, and `DOWN`. Vibrating a calm `IDLE` sprite does *not* read as getting punched in the jaw or doubled over by a gut blow.
2. **Windup looks identical to Hurt:** Both `ST_WINDUP` and `ST_HURT` blink the sprite (`frame & 1`), forcing players to guess whether an enemy is stunned or about to hit them.
3. **Hitstop freezes without victim vibration:** Currently `g->hitstop` pauses the whole game loop uniformly. In classic Capcom / Technos beat-'em-ups (*Double Dragon*, *Final Fight*, *Streets of Rage 2*), **the attacker freezes in the impact pose while the victim vibrates ±2px along the hit vector and flashes an inverse 1–2 frame silhouette** during hitstop—then *snaps* into knockback the instant hitstop ends.
4. **Flat reaction ladder:** Enemies only have `ST_HURT` (tiny slide) and `ST_KNOCKDOWN` (pop up). There is no distinction between **Light Snap-Back** (keeps enemy right in front of your fist for combos), **Heavy Gut-Double-Over** (longer stagger + push), **Airborne Launch / Juggle**, **Ground Bounce**, and **Armor Clank** (hyper-armor soak).
5. **Invisible Poise & Resistance:** Players cannot see *why* an Iron Bruiser or Boss ignored a light jab, nor how close they are to a Poise Break (`ST_STUNNED`).
6. **Stacking & unfair wakeup:** Enemies path to the exact same `(p->x ± dist, p->y)` coordinate and overlap pixel-on-pixel, obscuring telegraphs and creating messy multi-hit clumps.

---

## 2. The Anatomy of Arcade 手感 (Frame-by-Frame Hit Timeline)

Every landed melee hit MUST execute this exact **5-beat choreography**:

| Beat | Timing | Attacker | Victim (Enemy) | World / Audio / VFX |
|---|---|---|---|---|
| **1. Contact** | Frame `0` | Locks in `WPOSE_STRIKE_*` | Faces attacker (`-dir`), `hurt_flash` set, damage & poise deducted | Impact starburst spawns at **weapon `tip` / fist contact point** (not enemy center). Play material-matched SFX (`FLESH`/`SLASH`/`CRUSH`/`CLANK`). |
| **2. Hitstop Freeze** | Frames `1..N`<br>(Light/Med `4f`, Heavy/Kick `5f`, Finisher/Break/KO `7f`; Player hurt `4f`/`6f`) | **Frozen solid** in strike pose (creates perceived force!) | **Vibrates** `±2px` on X (`(hitstop & 1) ? -2 : 2`) in `SPR_*_HURT_HI` / `HURT_LO` pose; **Frame 1–2 renders crisp solid `SH_PALE` silhouette with `SH_INK` outline** (instant impact flash) | `g->shake` ticks (`0` light, `2` med, `4–6` heavy). World/other enemies pause cleanly. |
| **3. Impulse Release** | Frame `N+1` | Resumes recovery/cancel window | Launches with `vx, vz` according to **Hit Reaction Tier**; particles burst outward in `dir` | Floating damage number pops with upward arc (`vz`), larger/bold on `CRIT!` / `SWEET!` / `RIPOSTE!`. |
| **4. Hitstun Hold** | Frames `N+2..End` | Free to chain `P2`/`P3` or `K` | Holds clear stagger pose (`HURT_HI` snaps head back → settles into `HURT_LO` hunch), `vx` decays with ground friction (`0.80` light, `0.86` shove) | `ai_cd` is reset so enemy **never** instant-counters on frame 1 of recovery. |
| **5. Recovery / Bounce** | End of stun | Neutral / next combo | Grounded foes return to `ST_IDLE` with `8–16f` post-stun grace (`ai_cd`); knocked-down foes hit ground → **1 crisp bounce** (`vz = 1.8f`) → lie flat `18f` → rise with `14f` wakeup invuln. | Dust puff on ground impact & bounce. |

> **Critical Engine Change:** Separate `g->hitstop` from rendering so `draw_fighter()` still animates **victim hitstop vibration** (`victim->hitstop_shake`) and **impact spark expansion** while `game_update()` skips physics/timers during `g->hitstop > 0`.

---

## 3. Required Enemy Sprite & Pose Set (Per Chassis)

Every enemy chassis (`WILLIAMS`, `ROPER`, `LINDA`, `ABOBO`, plus `HERO` for Shadow Jimmy) MUST support **7 distinct readable silhouettes** (expanded from 3):

| Pose ID | Silhouette Description | When Used |
|---|---|---|
| `POSE_IDLE` | Balanced combat stance, subtle 2-frame breathing bob | `ST_IDLE` |
| `POSE_WALK` | Forward stride (alternates with `POSE_IDLE` every 9f) | `ST_WALK` |
| `POSE_WINDUP` | **Arm/weapon cocked far back**, torso coiled, front foot planted | `ST_WINDUP` (Telegraph!) |
| `POSE_ATK` | Full forward strike extension (punch, slash, slam, charge) | `ST_PUNCH1`, `ST_CHARGE`, `ST_SLAM` |
| `POSE_HURT_HI` | **Head snapped back**, arms flung slightly out, torso leaning away from hit | High/Light/Medium hits (`P1`, `P2`, `Slash`, `Whip`) |
| `POSE_HURT_LO` | **Doubled over clutching gut**, knees bent, head dropped low | Heavy/Gut hits (`K1`, `Hammer`, `Shield Bash`) & `ST_STUNNED` (kneeling/swaying) |
| `POSE_DOWN` | Airborne tumble (tilted/horizontal while `z > 0`) → flat on ground (`z == 0`) | `ST_KNOCKDOWN`, `ST_DEAD` |

*Practical asset rule for `pack_assets.py`:* `POSE_WINDUP`, `POSE_HURT_HI`, and `POSE_HURT_LO` can be hand-crafted or cleanly generated per chassis in `pack_assets.py` (with pixel-accurate head snap, torso lean, and arm displacement + clean 1px `SH_INK` re-outline) so every single enemy on screen has an unmistakable body-language read at 320×200!

---

## 4. Enemy Resistance Tiers & Hit-Reaction Matrix

Enemies are classified into **4 Resistance Tiers** (driven by `EnemyDef.tier` / `poise` + `elite`/`boss` flags). This replaces ad-hoc `if (def->poise >= 55)` checks with predictable, readable rules:

| Tier | Archetypes | Behavior on `LIGHT` Hit | Behavior on `MEDIUM` Hit | Behavior on `HEAVY` Hit | Behavior on `LAUNCH` / `KNOCKDOWN` | On Poise Break (`poise <= 0`) |
|---|---|---|---|---|---|---|
| **T0: Fodder** (`poise < 40`) | Ash Thug, Bomb Tosser, Chain Rogue, Claw Shinobi | Full `HURT_HI` (`26f`), tiny push (`vx=0.4`) — **stays in combo reach** | Full `HURT_HI` (`32f`), medium push (`vx=1.0`) | `HURT_LO` doubled-over (`38f`), shove (`vx=2.2`) | Immediate airborne launch (`vz=3.2, vx=2.6`) + ground bounce | `ST_STUNNED` (`70f`), orbiting stars, `1.65×` riposte dmg |
| **T1: Tough / Armored** (`poise 40..85`) | Iron Bruiser, Buckler Grd, Spear Bandit, Crypt Guard | Short `HURT_HI` (`18f`), low push (`vx=0.3`); **resists interrupt during `ST_CHARGE`/`ST_SLAM`** (Armor Clank!) | `HURT_HI` (`24f`), push (`vx=0.8`) | `HURT_LO` (`32f`), interrupts `ST_WINDUP`! (`vx=1.8`) | Knockdown (`vz=2.8, vx=2.2`) | `ST_STUNNED` (`65f`), armor shatters visually |
| **T2: Elite** (`e->elite == 1`) | Any Elite variant | Brief flinch (`14f`) in neutral; **Hyper-Armor** during active attacks (`CLANK!`) | `HURT_HI` (`20f`), cancels `ST_WINDUP` | `HURT_LO` (`28f`), shoves back | Launches if `poise <= 50%`, else heavy `HURT_LO` (`30f`) | `ST_STUNNED` (`60f`), opens for full combo/grab |
| **T3: Boss** (`e->is_boss == 1`) | Iron Ox Abobo, Master Chin, Lord Jiangshi, Shadow Jimmy | **No interrupt** during attacks (Armor Clank + `2f` hitstop); micro-flinch (`8f`) in idle/walk | Micro-flinch (`10f`) in idle/walk; interrupts only if `poise <= 25%` | `HURT_LO` stagger (`18f`) in neutral/windup; heavy `5f` hitstop | Stagger (`20f`) + push (`vx=1.2`); **only launches on Poise Break or KO** | `ST_STUNNED` (`55f`), kneeling pose, massive riposte window |

### 4.1 Combo-Preserving Pushback & Clinch Grab Rules (Crucial for *Double Dragon* Feel)
- **Combo-Locking Openers (`P1`, `P2`, Claws, Sai):** MUST apply generous hitstun (`32–36f` on normal foes) with tiny horizontal reel (`vx = 0.25..0.32f`, friction `0.78`) so the enemy stays cleanly inside your melee reach for the entire 3-hit string!
- **Only finishers (`P3`), Kicks (`K1`/`K2`), and Heavy weapons (Hammer/Shield/Halberd)** shove or launch enemies away to create space.
- **Intentional Clinch Grab:** Walking into a fresh enemy while wielding a weapon MUST NOT hijack sword swings into an accidental grab. Clinch grab triggers **only** when the enemy is already reeling/dizzy (`ST_HURT` / `ST_STUNNED`) OR when the player is bare-handed (`WPN_NONE`).
- **Corner Pushback Transfer:** If an enemy is pinned against a screen/arena lock wall (`x <= lock_x + 14` or `x >= lock_x + SCREEN_W - 14`), transfer `50%` of excess knockback onto the *attacker* (slight recoil) so wall combos feel physical instead of clipping into the border.

### 4.2 Hyper-Armor & Poise Visual Feedback (Zero Mystery)
When a player hits an enemy who has **Hyper-Armor** (e.g., Charger mid-rush, Elite mid-swing, Boss in attack):
- **DO NOT** silently ignore the hit!
- Trigger **Armor Clank Feedback**:
  1. `2f` sharp hitstop + `SFX_HIT_CLANK` (metallic clang).
  2. Enemy flashes `SH_PALE` outline for 2 frames with **0 recoil** (visually communicating "immovable!").
  3. Spawn 4 bright `SH_PALE` spark flecks bouncing off the enemy's chest.
  4. Deduct full `poise_dmg` so heavy attacks still crack them open!
- **Poise Bar (Diegetic Mini-Bar):** For Elites, Tough enemies (`T1+`), and Bosses, draw a **2px-tall poise underline** directly beneath their mini HP bar (`SH_MINT` fill inside `SH_INK`). When poise drops below `30%`, it blinks—telling the player "one more Kick or Heavy hit will STUN them!"

### 4.3 Airborne Juggle & Ground Bounce Rules
- When an enemy is launched (`ST_KNOCKDOWN`, `z > 0`, `vz > 0` or early fall):
  - Allow **1 follow-up air juggle hit** (`juggle_count < 2`) from `ST_AIR_KICK`, `SK_DRAGON_UPPER`, `WPN_WHIP`, or `P3` uppercut, popping them up slightly (`vz = 2.4f`) with `"JUGGLE!"` feedback and `4f` hitstop.
  - After `juggle_count >= 2` (or once flat on the floor), enemy becomes non-juggleable to prevent infinite loops.
- **Ground Bounce:** On first landing (`z <= 0` with `|vz| > 1.8f`), bounce once (`vz = 1.6f`, `vx *= 0.55f`), spawn 4 street dust pixels (`SH_TEAL`/`SH_MINT`), play `SFX_THUD`, then settle flat for `18f` before rising with `14f` wakeup invuln (blinking cleanly, no attack allowed for `16f` after standing).

---

## 5. Readable Attack Telegraphs (Telegraph → Action → Impact)

Every enemy attack MUST be readable at a glance, even in a 3-enemy brawl:

1. **Distinct Windup Pose (`POSE_WINDUP`):** Enemy visibly cocks fist/weapon back (NEVER reuse `POSE_ATK` or `ST_HURT` blinking!).
2. **Overhead Telegraph Cue:**
   - Normal attack: crisp 5×7 `!` glyph (`SH_PALE` fill, `SH_INK` border) pops above the enemy's head for the first `8f` of windup.
   - Unblockable / Heavy / Charge / Slam attack: pulsing `!!` + 1-frame `SH_PALE` weapon glint at `hand_socket` + rising telegraph chime (`SFX_TELEGRAPH`).
3. **Windup Freeze-Point:** Enemy locks facing direction (`e->facing`) **6 frames before windup ends**—rewarding players who jump (`L`) over or sidestep vertically (`W`/`S`) out of the lane!
4. **Recovery Window (Punish Opening):** After whiffing a Heavy, Charge, or Slam attack, enemies hold `POSE_ATK`/`WPOSE_FOLLOW` for `14–22f` with lowered poise resistance (`1.25×` poise damage taken), rewarding dodge-and-punish play.

---

## 6. AI Architecture: *Double Dragon* Pacing, Positioning & Archetype Roles

### 6.0 The *Double Dragon* Pacing Law (Speed, Footwork & Anti-Spam)
Playtesting proved that **enemy speed and movement discipline make or break beat-'em-up feel**:
- **35%–52% Speed Law:** The grounded player walks at `1.08f px/f` X (`0.58×` Y). **Every enemy MUST walk at `0.36f–0.56f px/f`**:
  - Heavy / Brute / Guard (`HAMMER`, `SHIELD`, Boss tanks): `0.36f–0.42f px/f`
  - Standard Brawler / Duelist (`ASH THUG`, `DAO BRIGAND`, `IRON RONIN`): `0.42f–0.48f px/f`
  - Agile / Striker / Final Boss (`CLAW SHINOBI`, `SECT MASTER`, `SHADOW JIMMY`): `0.48f–0.56f px/f`
  - Anything `>= 0.80f px/f` feels like skating/kiting and breaks deliberate lane footsies.
- **Honest Footwork (No Walking-in-Place):** Enemies only enter `ST_WALK` when their position actually changes; when squared up at attack range waiting on `ai_cd`, they stand cleanly in `ST_IDLE` facing the player.
- **Anti-Spam Discipline:** Standard and showcase street fighters MUST NOT spam invincible backflips or armored rocket dashes. Prefer honest `AI_BRAWLER` spacing (`18f+` readable telegraph, `30–40f` punish recovery) over gimmicky evasion spam.

### 6.1 Engagement Slot, 1v1 Nearest-Side & Token System (No More Mosh Pits)
Instead of every active enemy walking blindly onto the same pixel:
- **Nearest-Side 1v1 Rule (Slot-0):** The primary engaged enemy (`slot 0`) ALWAYS approaches the player's **nearest side** (`(e->x >= p->x) ? +1 : -1`). It must **NEVER** walk *through* the player just to reach a hardcoded left/right flank. Only secondary flankers (`slot >= 1`) wrap to the opposite side.
- **Attack Tokens (`diff_max_atks`):** `1` in Area 0, `2` in Areas 1–2, `3` in Area 3 / NG+. Only enemies holding an active token may enter `ST_WINDUP`.
- **Combat Ring Slots:** Assign each engaged enemy a preferred slot relative to the player:
  - **2 Inner Slots:** `(p->x ± 28..36, p->y)` (nearest side first, then opposite flank).
  - **Outer Orbit Slots:** `(p->x ± 68, p->y ± 14)` — enemies without a token circle, pace, or wait at mid-range instead of dogpiling onto the player's hitbox.
- **Soft Separation Force:** Every frame in `ST_WALK`, apply a gentle repulsion (`0.35px/f`) between any two living enemies closer than `18px` in X and `10px` in Y so silhouettes NEVER merge into an unreadable blob.

### 6.2 Behavioral Archetype Contracts (`AiStyle`)

| `AiStyle` | Ideal Range | Signature Behavior | Player Counterplay |
|---|---|---|---|
| `AI_BRAWLER` | `26px` | Approaches inner slot, 1-2 jab combo with clear `15f` windup. | Out-range with weapons, or interrupt with `J` combo. |
| `AI_POKER` | `42–52px` | Holds mid-range, lunging whip/staff poke, then hops back (`vx=-3.0`). | Jump-kick (`L+K`) over poke, or close in with `Dash`/Whip yank. |
| `AI_CHARGER` | `45–120px` | Plants feet (`POSE_WINDUP` + `!!` for `20f`), then rockets horizontally with **Hyper-Armor** (`ST_CHARGE`). | Sidestep Y (`W`/`S`) or Jump (`L`), then punish long `20f` recovery! |
| `AI_JUMPER` | `40–90px` | Crouches (`18f`), leaps high into a seismic dive-slam (`ST_SLAM`, 56px ring). | Walk out of shadow circle or anti-air with `SK_DRAGON_UPPER` / `P3`. |
| `AI_THROWER` | `85–135px` | Keeps outer ring, lobs parabolic bombs/daggers; panics and back-hops if player closes `< 32px`. | Rush down, jump over projectile, or bowl another enemy into them. |
| `AI_GUARD` | `30–36px` | Holds **Front Guard Stance** (weapon/shield forward) that clanks light `J` jabs (`50%` dmg, 0 stagger). | Break immediately with **Kick (`K`)**, **Heavy weapons (Hammer/Shield/Halberd)**, **Grab**, or flank behind! |
| `AI_ASSASSIN` | `34–95px` | Fast strafer; after taking 2 light hits (if not stunned), can **backflip-evade** out of combo and counter-lunge. | Lock down with Heavy stun, Grab, or punish the predictable lunge landing. |
| `AI_BOSS_MULTI` | Dynamic | 3-move rotating pattern + **Phase 2 Enrage at ≤50% HP** (shorter windups, upgraded combo chains, 1.25× speed, visual aura). | Read telegraphs, build poise damage with Kicks/Heavy hits to trigger `ST_STUNNED` riposte bursts! |

### 6.3 World-Enemy Interaction Rules (Bonfires & Loot)
- **Darkened Non-Blocking Bonfires:** When any living enemy is within `SHRINE_CLEAR_RADIUS` (`140px`) of a bonfire, the bonfire **darkens/extinguishes visually** (no flame, no embers, no shaded zone, no prompt) and completely ignores `J` so pressing `J` attacks enemies normally instead of blocking or interrupting the player.
- **Ultra-Rare Skill Drops:** Skill scrolls drop rarely (`2%` normal / `8%` elite / `25%` boss) so unlocking new motion skills feels earned and exciting.

### 6.4 Verified Reference Benchmark: `IRON RONIN` (Vertical Slice)
`IRON RONIN` (`ENEMY_DEFS[24]`, `chassis=5`, `/test.html` 1v1 arena) is the playtest-approved gold standard all other enemy chassis must match:
- **Stats & Pacing:** `HP=82`, `Poise=52`, `DMG=14`, `Speed=0.44f px/f`, `AI_BRAWLER`, `38px` Odachi slash, `18f` telegraph (`POSE_WINDUP` + `!`/`!!` + 6f facing lock), `38f` recovery.
- **Visuals:** Full 7-pose silhouette set (`IDLE`, `WALK`, `WINDUP`, `ATK`, `HURT_HI`, `HURT_LO`, `DOWN`), pixel-measured `get_hand_socket()` per pose, victim-only hitstop vibration + 2-frame inverse `SH_PALE`/`SH_INK` silhouette, 2px poise underline bar, capped 2-hit air juggle, and 1-bounce knockdown/wakeup invuln.

---

## 7. Data-Driven Enemy Definition (`EnemyDef` Extensions)

Extend `EnemyDef` and `Fighter` cleanly so all 24+ enemies and 4 bosses run on the exact same engine rules:

```c
typedef enum {
    RES_FODDER = 0,   /* T0: full hitstun on all hits */
    RES_TOUGH,        /* T1: hyper-armor on charge/slam, shorter light stun */
    RES_ELITE,        /* T2: hyper-armor on active attacks, heavy knockdown threshold */
    RES_BOSS          /* T3: stagger only on heavy/poise break */
} ResistTier;

/* Added to Fighter struct: */
uint8_t  hurt_pose;       /* 0=none, 1=POSE_HURT_HI, 2=POSE_HURT_LO */
uint8_t  hitstop_shake;   /* >0: vibrates ±2px & flashes inverse silhouette during g->hitstop */
uint8_t  juggle_count;    /* Tracks air-juggle hits before knockdown protection */
uint8_t  bounced;         /* 0 = hasn't done ground bounce yet on current knockdown */
uint8_t  wakeup_invuln;   /* Brief invuln frames after rising from knockdown */
uint8_t  guard_active;    /* 1 for AI_GUARD front-guard stance (broken by Kick/Heavy) */
int8_t   slot_side;       /* -1 left slot, +1 right slot, 0 outer orbit */
```

---

## 8. Implementation Checklist (Phased)

1. **Phase 1 — Victim-Only Hitstop Vibration & Inverse Flash:** Decouple victim vibration (`hitstop_shake`) and 2-frame `SH_PALE`/`SH_INK` impact silhouette from `g->hitstop` pause in `game.c` / `sprites.c`.
2. **Phase 2 — 7-Pose Enemy Sprites:** Add `POSE_WINDUP`, `POSE_HURT_HI`, and `POSE_HURT_LO` per enemy chassis in `pack_assets.py` / `assets_data.h` / `sprites.c`.
3. **Phase 3 — Hit-Reaction Ladder, Armor Clank & Poise Bar:** Implement `ResistTier` + `HitWeight` matrix, combo-preserving light pushback, Armor Clank VFX/SFX, 2px poise underline, air-juggle (`max 2`), and 1-bounce knockdown/wakeup rules.
4. **Phase 4 — Telegraph Cues & Crowd Spacing:** Replace windup blinking with `POSE_WINDUP` + `!`/`!!` overhead cues + facing lock 6f before strike; add combat ring slots + soft enemy separation in `update_enemies()`.
