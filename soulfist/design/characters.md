# SOUL FIST — Playable Character Roster (`design/characters.md`)

> **Governing Principles:** [`principles/redesign.md`](../principles/redesign.md).
> **Core Rule:** Each character carries **one permanent, unbreakable signature weapon**, owns **character-specific 16-color indexed animations** for all basic attacks and all skills in their Weapon Family, and has **distinct physics** (walk speed, jump height, gravity, HP, poise, weight).

---

## 1. Roster Overview (8 Playable Fighters across 6 Weapon Families)

| # | Char ID | Name | Inspiration / Archetype | Weapon Family | Permanent Weapon | Height | Walk | Jump `vz` | Grav | HP | Poise | Weight |
|---:|---|---|---|---|---|---:|---:|---:|---:|---:|---:|---|
| 0 | `CHAR_KAI` | **KAI** | *Double Dragon* street martial artist | `FAM_UNARMED` | Bare Fists & Kicks | 40px | 1.08 | 4.6 | 0.28 | 100 | 60 | Medium |
| 1 | `CHAR_KURO` | **KURO** | *Iori Yagami (八神庵)*-inspired feral flame brawler | `FAM_UNARMED` | Razor Claws & Violet Flame | 40px | 1.16 | 4.8 | 0.29 | 92 | 50 | Light-Med |
| 2 | `CHAR_SHION` | **SHION** | *Ukyo Tachibana (橘右京)*-inspired pale iaido ronin | `FAM_1H_BLADE` | Slender Curved Katana | 40px | 1.14 | 4.9 | 0.27 | 85 | 42 | Light |
| 3 | `CHAR_ALDRIC` | **ALDRIC** | Iron-clad crusader vanguard | `FAM_1H_BLADE` | Cruciform Longsword | 40px | 0.98 | 4.1 | 0.30 | 118 | 82 | Heavy-Med |
| 4 | `CHAR_GORR` | **GORR** | Towering war-hammer juggernaut | `FAM_2H_HEAVY` | Colossal War Hammer | 44px | 0.84 | 3.7 | 0.33 | 140 | 115 | Super Heavy |
| 5 | `CHAR_JIN` | **JIN** | Acrobatic sky-temple monk | `FAM_POLEARM` | Iron-Capped Bo Staff | 40px | 1.10 | 5.5 | 0.22 | 95 | 55 | Light (Air) |
| 6 | `CHAR_VERA` | **VERA** | Agile shadow chain-whip rogue | `FAM_FLEXIBLE` | Barbed Steel Chain Whip | 40px | 1.13 | 4.9 | 0.26 | 88 | 45 | Light |
| 7 | `CHAR_BROM` | **BROM** | Unstoppable iron bulwark | `FAM_SHIELD` | Spiked Iron Greatshield | 42px | 0.90 | 3.9 | 0.32 | 135 | 125 | Super Heavy |

> **Vertical Slice Priority (Build First):** **#0 KAI** (`FAM_UNARMED`), **#1 KURO** (`FAM_UNARMED`), and **#2 SHION** (`FAM_1H_BLADE`). Having **KAI + KURO** in the same family proves that two characters sharing `FAM_UNARMED` scrolls look and play completely differently; **SHION** proves 16-color blade art + `AIR_ONLY` iaido skills.

---

## 2. Detailed Character Profiles & 16-Color Semantic Palettes

Every character maps the **15 semantic palette indices** (`K, D, B, L, S, s, H, W, M, P, R, r, O, G, Y`) to their own signature 16-bit colors, and collapses cleanly to 4-color GB if desired.

### 0. KAI — *Street Dragon Brawler* (`FAM_UNARMED`)
- **Visual Silhouette:** Classic 1990 arcade martial artist — cobalt blue sleeveless gi/vest (`D/B/L`), crimson headband & wrist wraps (`R/r`), black martial trousers & boots (`H`), muscular arms (`S/s`), golden Chi sparks (`G/Y`).
- **Basic Moveset:**
  - `J` (`R1`): `kai_r1_jab` → `kai_r1_cross` → `kai_r1_uppercut` *(Launch)*
  - `K` (`R2`): `kai_r2_sidekick` *(Heavy pushback & guard-crack)*
  - `L+J` / `L+K` (`Air`): `kai_air_kick` *(Classic Double Dragon flying jump kick)*
  - `I` (`L2` Signature Art, 50 Chi): `kai_l2_dragon_fury` *(Armored 5-hit advancing fist barrage + skyward uppercut)*
- **16-Color Palette (`PAL_KAI`):**
  - `K:#0C0A14`, `D:#1A3468`, `B:#2E64C8`, `L:#6AA4F0`, `S:#B86B4B`, `s:#F2B482`, `H:#201A28`, `W:#485468`, `M:#9CB0C8`, `P:#F8F4E8`, `R:#9E1C2C`, `r:#E83B3B`, `O:#7A4828`, `G:#F0A830`, `Y:#FFF6A8`.

### 1. KURO — *Violet-Flame Outcast* (`FAM_UNARMED`, *Iori Yagami / 八神庵*-inspired)
- **Visual Silhouette:** Tall, lean, slightly hunched predator stance — dark charcoal-indigo tailcoat with flaring coattails (`D/B/L`), crisp white inner shirt & collar strap (`P`), crimson-maroon cuffed trousers (`R/r`), spiky dark-crimson hair (`H`/`r`), feral claw-posed fingers (`S/s`), and **signature violet-magenta cursed flames (`G:#B030E8`, `Y:#F8B8FF`)**.
- **Distinct Feel vs KAI (same `FAM_UNARMED` family):**
  - Faster walk (`1.16` vs `1.08`), lower posture, **raking slash-claws + eerie violet flame trails** instead of upright punches.
  - Lower poise (`50`) — glass-cannon pressure monster that shreds crowds with multi-hit claw chains and ground-crawling violet fire waves.
- **Basic Moveset:**
  - `J` (`R1`): `kuro_r1_rake` → `kuro_r1_backclaw` → `kuro_r1_xrend` *(Twin violet-flame X-slash)*
  - `K` (`R2`): `kuro_r2_knee_crush` *(Advancing feral knee + downward slam)*
  - `L+J` / `L+K` (`Air`): `kuro_air_claw` *(Diagonal downward raking dive-claw)*
  - `I` (`L2` Signature Art, 55 Chi): `kuro_l2_crimson_maiden` *(Blazing dash grab → 6-hit feral claw shred → violet pillar detonation)*
- **16-Color Palette (`PAL_KURO`):**
  - `K:#0C0814`, `D:#1E1A2C`, `B:#342C4A`, `L:#5C5278`, `S:#B87864`, `s:#F2C4AC`, `H:#4A1424`, `W:#524868`, `M:#A89EC0`, `P:#F6F2FA`, `R:#881830`, `r:#D82848`, `O:#3C2830`, `G:#B030E8`, `Y:#F8B8FF`.

### 2. SHION — *Pale Swallow Ronin* (`FAM_1H_BLADE`, *Ukyo Tachibana / 橘右京*-inspired)
- **Visual Silhouette:** Slender, graceful, slightly forward-crouched iaido stance — flowing pale ice-white & sky-blue haori coat (`D/B/L`), deep indigo-navy hakama trousers (`H`), long tied-back dark-teal ponytail (`W`), pale stoic complexion (`S/s`), slender curved katana held at the hip in a black lacquer scabbard (`O`/`M`/`P`), and **icy-cyan / blazing-amber flash arcs (`G/Y`)**.
- **Distinct Feel:**
  - Lightning startup (`3–4f` active flash), crisp long horizontal step-in slashes, **elite mid-air `AIR_ONLY` swallow-arc techniques** (leaping backward or forward while carving a flaming crescent slash).
  - Fragile HP (`85`) and low poise (`42`) — rewards clean spacing, air cancels, and surgical iai punishes.
- **Basic Moveset:**
  - `J` (`R1`): `shion_r1_draw` → `shion_r1_return` → `shion_r1_flash_cut` *(Step-through iai slash)*
  - `K` (`R2`): `shion_r2_snow_arc` *(Low crouched sweeping upward draw that pops foes up for air follow-ups)*
  - `L+J` (`Air`): `shion_air_cut` *(Quick horizontal mid-air crescent slash)*
  - `I` (`L2` Signature Art, 55 Chi): `shion_l2_six_petals` *(Blink-dash through all foes in a line → delayed 3-tick flashing petal-slash burst)*
- **16-Color Palette (`PAL_SHION`):**
  - `K:#0A0E18`, `D:#6888B0`, `B:#B4CCE6`, `L:#ECF4FF`, `S:#C49080`, `s:#F6D4C2`, `H:#1A2440`, `W:#344864`, `M:#9EB8D4`, `P:#FFFFFF`, `R:#7A2438`, `r:#D4445C`, `O:#2A2228`, `G:#58C8F8`, `Y:#FFF8C0`.

### 3. ALDRIC — *Iron Vanguard Knight* (`FAM_1H_BLADE`)
- **Visual Silhouette:** Broad-shouldered armored knight — gunmetal plate armor (`W/M/P`), royal navy-gold surcoat (`D/B/L` + `G`), crimson plume (`R/r`), cruciform knight longsword held upright in two-handed/one-handed guard.
- **Distinct Feel vs SHION (same `FAM_1H_BLADE` family):** Heavy armored trades (`82` poise), deliberate cleaves, wide arc coverage, zero crouching fragility.
- **16-Color Palette (`PAL_ALDRIC`):**
  - `K:#0C0C14`, `D:#1C2C54`, `B:#34508C`, `L:#6488C8`, `S:#B07054`, `s:#E8B08A`, `H:#24242E`, `W:#4E5868`, `M:#98A8BC`, `P:#F4F6FA`, `R:#8E1C24`, `r:#DC343C`, `O:#684024`, `G:#E4A828`, `Y:#FFF2A0`.

### 4. GORR — *Anvil Colossus* (`FAM_2H_HEAVY`)
- **Visual Silhouette:** Towering `44 px` silhouette, massive bronze-iron pauldrons, spiked belt, colossal blunt war hammer resting over one shoulder.
- **16-Color Palette (`PAL_GORR`):**
  - `K:#100A0C`, `D:#482C20`, `B:#784830`, `L:#B0744C`, `S:#A86444`, `s:#DC9C74`, `H:#281C18`, `W:#464A54`, `M:#8890A0`, `P:#E8ECF0`, `R:#8A2018`, `r:#D84028`, `O:#5A3820`, `G:#F09020`, `Y:#FFF098`.

### 5. JIN — *Sky-Temple Bo Monk* (`FAM_POLEARM`)
- **Visual Silhouette:** Lean agile temple monk — saffron-ochre robes (`D/B/L`), crimson sash (`R/r`), wrapped shins, long iron-capped hardwood bo staff (`O`/`M`/`P`).
- **16-Color Palette (`PAL_JIN`):**
  - `K:#120C08`, `D:#884414`, `B:#C86C1C`, `L:#F0A438`, `S:#B46C48`, `s:#ECA878`, `H:#261C18`, `W:#4A5058`, `M:#98A4B0`, `P:#F8F4E4`, `R:#8C1C1C`, `r:#DC3828`, `O:#6E3C1C`, `G:#60D8A0`, `Y:#E8FFF0`.

### 6. VERA — *Shadow Chain Rogue* (`FAM_FLEXIBLE`)
- **Visual Silhouette:** Sleek hooded rogue — deep emerald-teal cloak & scarf (`D/B/L`), dark leather gear (`O`/`H`), gleaming silver-steel barbed chain whip (`W/M/P`).
- **16-Color Palette (`PAL_VERA`):**
  - `K:#081010`, `D:#144438`, `B:#24745C`, `L:#50B08C`, `S:#B8745C`, `s:#F0B898`, `H:#1E1826`, `W:#485460`, `M:#A0B4C4`, `P:#F0F8FC`, `R:#7E1C44`, `r:#D43874`, `O:#4C3224`, `G:#48E0B8`, `Y:#DCFFF4`.

### 7. BROM — *Iron Bulwark* (`FAM_SHIELD`)
- **Visual Silhouette:** Stocky fortress-like crusader (`42 px`) — dark steel greathelm & plate (`W/M/P`), forest-iron tabard (`D/B/L`), massive spiked iron greatshield braced forward.
- **16-Color Palette (`PAL_BROM`):**
  - `K:#0A0E12`, `D:#203828`, `B:#386044`, `L:#649870`, `S:#A86A4C`, `s:#E4A882`, `H:#22262C`, `W:#404C58`, `M:#8C9EB0`, `P:#EEF4F8`, `R:#88241C`, `r:#D44430`, `O:#5C3E24`, `G:#E8B838`, `Y:#FFF4A8`.
