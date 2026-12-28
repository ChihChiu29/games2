# SOUL FIST — Pose Design Guide (`docs/pose_design.md`)

> **Purpose:** Engineering and pixel-art standard for all canonical hero body poses (`design/poses.md`). Every new pose sprite MUST satisfy these rules before entering `scripts/pack_assets.py` or `data.c`.

---

## 1. Equal-Size & Anatomical Proportion Contract (MANDATORY)

**Rule:** **Every sprite representing the same character MUST be drawn at the exact same anatomical scale and head/torso/limb size as the baseline standing sprite (`SPR_HERO_IDLE`).**

Never mix canvas scales between poses (e.g., drawing new poses at `24×28` while existing standing poses are `40px` tall causes the character to visibly shrink/pop between frames).

### 1.1 Reference Scale (`SPR_HERO_IDLE`)
| Metric | Canonical Standing Value | Allowed Variance |
|---|---|---|
| **Baseline Canvas Height** | **`40 px`** (feet at `y = 39`, top of head near `y = 0..2`) | Exact `40 px` for all grounded upright poses |
| **Extended / Airborne Canvas** | Width may grow horizontally (e.g., `35–44 px` for lunge/kick/dash) and height up to `46 px` for overhead raised arms (`UPPERCUT`), **only by padding extra canvas** — NEVER by shrinking or enlarging the body | Body anatomy MUST stay 1:1 with `SPR_HERO_IDLE` |
| **Prone Canvas (`POSE_DOWN`)** | Flat horizontal (`40×24 px`), lying along the same `y = H - 1` ground baseline | Body length ≈ standing height (`~38–40 px`) |
| **Crouched / Slide Poses (`COIL`, `SWEEP`, `SLAM`)** | **Full `40 px` canvas height** with empty transparent headroom above the crouched head | Head/torso/leg **pixel thicknesses** MUST match `SPR_HERO_IDLE` 1:1 (do NOT crop canvas to `24×28` or scale down) |
| **Head Bounding Box Size** | Same `w×h` (approx. `~9×9 px` incl. outline/hair/headband) across **all 14 poses** | `±1 px` max |
| **Torso Width & Limb Thickness** | Same pixel stroke width for arms, legs, chest, and belt across **all 14 poses** | `±1 px` max |
| **Foot Baseline** | Every grounded pose MUST touch the bottom row `y = H - 1` (`y = 39` for `40 px` poses) | `0 px` drift (no floating) |

### 1.2 Visual Side-by-Side Rule
When adding or editing any pose sprite:
- Composite all 14 hero poses side-by-side on a **single 40 px baseline grid** (feet aligned at `y = 39`).
- A pose **fails review** if:
  1. The character's head looks noticeably smaller or larger than `SPR_HERO_IDLE`.
  2. The body visibly shrinks or stretches during transitions (`IDLE → COIL → DASH → LUNGE → RECOVER → IDLE`).
  3. The canvas width/height forces the sprite renderer (`draw_hero_with_weapon`) to use mismatched socket coordinates (`hx, hy`).
  4. A weapon grip anchor jumps across the torso because `hx, hy` was authored against the wrong canvas size.

---

## 2. Socket & Coordinate Contract

1. **Always author `(hx, hy)` against the REAL sprite dimensions `(w, h)` in `ASSET_SPRITES[]`**, never an assumed smaller box.
2. **Ground-bottom anchoring:** `draw_y` places the bottom row (`draw_y + h - 1`) at the fighter's ground plane `y`. All canvas padding above a crouched pose keeps the feet glued to the ground automatically.
3. **Horizontal center:** Mirroring (`eff_flip = (facing < 0) ^ flip_visual`) flips across `body_w - 1 - hx`, so keep the torso horizontally balanced relative to the fighter's logical `x` (or note any intentional lunge offset).
4. **No Pose-Based Weapon Hiding:** `weapon_visible = 0` is retired. Every pose must define all 4 `WeaponCarryMode` sockets (`CARRY_LEAD_SWING`, `CARRY_BACK_TUCK`, `CARRY_TRAIL`, `CARRY_BRACE`).
5. **Prone Clamp (`POSE_DOWN`):** Clamp `wpn_draw_y` so `wpn_draw_y + wpn_h <= draw_y + ASSET_SPRITES[SPR_HERO_DOWN].h` (never hardcode `28`).

---

## 3. Palette & Readability Contract

- **4-Shade Palette:** `SH_INK` (`#071820`) 1px outer outline on every silhouette edge; `SH_TEAL` shadow gi/limbs; `SH_MINT` lit midtone; `SH_PALE` headband tails, knuckles, rim highlights.
- **Silhouette Separation:** Adjacent poses in any `PoseKey` sequence must differ unmistakably in silhouette (e.g., `COIL` crouches back, `DASH` leans forward 40°, `LUNGE` extends horizontally, `RISE` stretches upward, `SLAM` drops downward, `SPIN` twists center, `SWEEP` slides low along the floor).

---

## 4. Pre-Commit Pose Audit Checklist

- [ ] Every hero pose sprite uses **equal anatomical scale** (`SPR_HERO_IDLE` head/torso/limb size ±1px).
- [ ] Every grounded pose uses **exact `40 px` canvas height** (or `46 px` for vertical reach like `UPPERCUT`), with feet on `y = H - 1`.
- [ ] No sprite is shrunk/cropped to a smaller scale canvas (like `24×28`).
- [ ] All `(hx, hy)` socket coordinates in `design/poses.md` and `POSE_DEFS[]` match the **actual** `ASSET_SPRITES[sid].{w, h}` pixel coordinates of the painted hand/hip.
- [ ] `POSE_DOWN` ground clamp references `body_h` (`ASSET_SPRITES[body_sid].h`), not a hardcoded constant.
- [ ] All 4 `WeaponCarryMode` sockets are verified clear of the head/legs/floor.
- [ ] Side-by-side contact sheet shows zero height/scale pop across `IDLE → COIL → DASH → LUNGE → RISE → SLAM → SPIN → SWEEP → RECOVER → IDLE`.
