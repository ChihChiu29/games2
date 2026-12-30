# Soul Fist — Canonical Art Style & Visual Consistency Rules

Every playable fighter, enemy, elite, boss, prop, map, and VFX sprite in **Soul Fist** MUST obey this style guide so the entire game looks hand-crafted by one single art director on `320×200`.

---

## 0. NEVER Use Fake or Crappy Game Art (Wait for Quota — Never Settle)
- **NON-NEGOTIABLE ZERO-SLOP RULE:** **NEVER** substitute fake, procedural-programmer, recycled, or low-quality art for real game art — not for characters, not for run/idle/attack animations, not for enemies/elites/bosses, not for VFX, and not for maps.
- **Wait for Quota Instead of Settling:** When `image-generator` quota is exhausted, **always wait (schedule a timer for quota reset)** rather than shipping crappy fallback sprites, raw Canvas shapes (`fillRect`/`ellipse`/`arc` pretending to be VFX/characters), mismatched stitched panels, or recycled frames masquerading as missing animations. Use the wait time for gameplay/code/design work, never for faking art.
- **Reject & Regenerate Ruthlessly:** If a generated asset fails visual audit (wrong proportions, muddy pixels, cut-off limbs, mismatched palette/perspective, or weak silhouette), **reject it immediately** — never rationalize or ship sub-par art as "good enough."

---

## 1. Canonical Character Proportions (The "Kurogami Anchor")
- **Visual Style Reference:** [kuro_sheet_basics.jpg](../assets_src/kuro_sheet_basics.jpg)
- **Target Aesthetic:** **Chunky 3.5-to-4-head-tall GBA beat-'em-up / Neo Geo Pocket / River City / Double Dragon Advance pixel art.**
- **Head-to-Body Ratio (NON-NEGOTIABLE):**
  - Head = **~28–33% of total standing height** (big, expressive anime eyes, bold hair silhouettes, readable facial expressions even at `40px` tall).
  - Compact, punchy torso and limbs with exaggerated hands/weapons so attacks read cleanly in motion.
- **STRICTLY BANNED:**
  - **NO tall, slender 6-head-tall realistic CPS2 / Street Fighter / Samurai Shodown proportions** (small heads turn into unreadable 4-pixel blobs when downscaled to `40px`).
  - **NO inconsistent outline weights or soft painterly/airbrushed gradients.**

---

## 2. Sprite Scale Hierarchy (`320×200` Playfield)
| Category | Standing Height | Max Baked Box | Notes |
|---|---|---|---|
| **Playable Fighters** (`KURO`, `SHION`, `KAI`) | **`40px`** | `64×48` | Identical chunky 3.5-head proportions across all fighters |
| **Standard Mobs** (`RONIN`, `SHINOBI`) | **`40px`** | `64×48` | Same chunky proportions as fighters |
| **Heavy Mobs** (`BULWARK`) | **`44px`** | `72×52` | Slightly broader silhouette, still chunky 3.5–4-head ratio |
| **Towering Elites** (`ELITE_ONI`) | **`56px`** | `104×70` | Physically dwarfs players (`1.4×` height), bold chunkiness |
| **Area Bosses** (`BOSS_KUROGANE`) | **`58px`** | `104×70` | Commanding boss presence with oversized weapon arcs |

---

## 3. Pixel Art & Palette Rules
1. **16-Color Semantic Indexed Palettes** with lossless collapse to the **4-color 1990 Game Boy mint-teal palette** (`#071820`, `#336856`, `#88C170`, `#E1F8D0`).
2. **Bold 1px Dark Outlines (`#071820`):** Every sprite and VFX must have a crisp dark silhouette outline so it pops cleanly against both bright streets and darkened Ult super-freeze frames.
3. **2–3 Tone Cel Shading:** Flat, intentional pixel clusters (Shadow → Base → Highlight) — zero muddy dithering or blurry anti-aliasing.
4. **Strict Pixel-Perfect Rendering:**
   - Always `ctx.imageSmoothingEnabled = false`.
   - Always integer `Math.round()` draw coordinates.
   - Zero `ctx.fillText()` (use our crisp 5×7 bitmap font) and zero `ctx.filter`.

---

## 4. Zero Geometric VFX Placeholders
- **NEVER** draw combat VFX (fire zones, energy beams, slashes, fireballs, pillars) with raw `ctx.ellipse()`, `ctx.fillRect()`, or `ctx.arc()`.
- All combat VFX must be **16-color indexed pixel-art sprites** baked into `data/vfx_sprites.json` with dark outlines, multi-tone flame/plasma ramps, and 4-color GB palette collapse support.

---

## 5. Animation Completeness & Kinetic Feel (The "Kurogami Standard")
Matching proportions alone is NOT enough — every fighter must match KUROGAMI's **snappy, complete arcade animation craft**:
1. **Dedicated Anticipation / Windup Poses (NEVER Recycle `IDLE` or `WALK`):**
   - Every attack (`J1`, `J2`, `J3`, specials, ults) MUST have a distinct coiled windup / anticipation pose (e.g. `coil crouch -> slash -> follow-through`), never `IDLE -> PUNCH -> IDLE`.
2. **Built-in Kinetic Motion Smears & Chi Arcs:**
   - Every active strike frame MUST draw bold pixel-art motion smears, blade arcs, or chi trails directly in the sprite silhouette (violet flames for KURO, cyan-white Iai crescents & flame-swallow arcs for SHION, crisp blue-white/gold martial shockwave smears for KAI) so hits explode off the screen.
3. **Exaggerated Silhouettes & Multi-Stage Specials:**
   - Push dynamic poses: deep crouched coils, stretched lunges, dramatic hair/headband/hakama billowing, and 3-stage signature sequences (windup → apex/rush → finisher/follow-through).
4. **Never Cannibalize Attack Slots for Locomotion:**
   - Keep `basics` focused on combat (`idle`, `windups`, `J1/J2/J3` smears, `air attack`); put `walk/hurt/guard/down` in their own dedicated sheet or non-combat slots so attacks never lose anticipation frames.
5. **Weapon Reach > Barehand Reach (Visual & Mechanical Rule):**
   - Any character or enemy wielding a weapon (e.g., **SHION**'s katana, future spear/axe/whip fighters) MUST visibly out-reach barehand fighters (`KURO`, `KAI`) on normal `J` attacks and skills — draw extended blade/weapon arcs (using wider horizontal sprite boxes or dedicated slash-extension VFX) that match their longer hitbox reach.

---

## 6. Anti-Regression Process Rules (Lessons from KURO vs SHION/KAI)
Why KUROGAMI succeeded while SHION & KAI regressed — and how we prevent it permanently:
1. **One Fighter at a Time (NEVER Batch Multiple Fighters in Parallel):**
   - Generate, bake, playtest in-browser, and get visual sign-off on **1 character completely** before starting the next. Parallel 6-sheet batches sacrifice choreography and QA depth.
2. **NEVER Name Realistic-Proportion Games in Prompts:**
   - Naming *"Street Fighter"* or *"Samurai Shodown"* pulls the image generator into tall 6-head CPS2 proportions (tiny faces, thin limbs). Always anchor prompts strictly to **chunky 3.5-head GBA / Neo Geo Pocket / River City** proportions and describe the costume, hair, and weapon directly.
3. **Paired `(Windup, Smear)` Combat Sheets:**
   - Every attack must have a dedicated coiled anticipation frame + an active strike frame with built-in pixel-art motion smears/chi arcs. Never spend combat sheet cells on `walk`, `hurt`, or `victory`.
4. **Playtest-Gated Signoff (Cropping Clean ≠ Done):**
   - A sprite sheet is NOT approved just because the chroma-key crop is clean. It only passes once `J1→J2→J3`, Air attack, and every Special feel snappy, weighty, and complete in live 60 FPS motion.

---

## 7. Mandatory Sprite Generation Checklist
Before committing ANY new `image-generator` sprite sheet:
1. **Prompt Anchor:** Explicitly instruct: *"Chunky 3.5-head-tall GBA beat-'em-up pixel art (Double Dragon Advance / River City / Neo Geo Pocket proportions — large expressive anime head ~1/3 of body height, compact punchy body, bold dark 1px outlines, 2–3 tone cel shading). Flat `#00FF00` chroma-key green background, strict 4×2 grid with wide gutters, ZERO text/labels/borders. NOT tall realistic 6-head Street Fighter proportions."*
2. **Side-by-Side Visual Audit:** Open the generated sheet AND the baked contact sheet via `read_file` alongside `kuro_sheet_basics.jpg`.
3. **Reject & Regenerate** immediately if head ratio is too small, frames bleed across grid cells, or outlines break down after quantization.
