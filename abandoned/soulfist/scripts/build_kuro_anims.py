#!/usr/bin/env python3
"""
Build all 15 KURO 16-color indexed animations from the three Nano Banana 4x2
sprite sheets (kuro_sheet_basics.jpg, kuro_sheet_sigs.jpg, kuro_sheet_skills.jpg).

Key quality guarantees:
  1. Valley-aware cell splitting (never slices VFX at fixed sw//4 boundaries).
  2. Uniform body scale anchored to KURO's standing idle pose = 38px (+2px ink
     outline = 40px, matching SPR_HERO_IDLE), so crouches don't inflate and
     rising uppercuts don't shrink KURO's body.
  3. Automatic body-only anchor_x (excludes G/Y flame/slash VFX pixels) so the
     ground shadow always stays locked under KURO's center of mass.
"""
import json
import os
from collections import deque
from PIL import Image

from import_sheet import load_char_palette, is_key_color, is_fringe_color, quantize_to_palette16

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC_DIR = os.path.join(ROOT, "assets_src")
ANIMS_DIR = os.path.join(SRC_DIR, "anims")


def find_split_cuts(sheet_rgb, cols=4, rows=2, key_mode="green"):
    """Find clean pure-green valley cuts near expected grid boundaries."""
    sw, sh = sheet_rgb.size
    px = sheet_rgb.load()

    # Horizontal cut between row 0 and row 1 (search middle 30% of height)
    y_cuts = [0]
    for r in range(1, rows):
        nom = int(round(sh * r / rows))
        lo, hi = max(1, nom - sh // 8), min(sh - 1, nom + sh // 8)
        best_y, best_nonkey = nom, 10**9
        for y in range(lo, hi + 1):
            nk = sum(1 for x in range(0, sw, 2) if not is_key_color(*px[x, y], key_mode))
            if nk < best_nonkey or (nk == best_nonkey and abs(y - nom) < abs(best_y - nom)):
                best_nonkey = nk
                best_y = y
        y_cuts.append(best_y)
    y_cuts.append(sh)

    # Per-row vertical cuts (search +/- 10% around nominal col boundaries)
    row_x_cuts = []
    for r in range(rows):
        y0, y1 = y_cuts[r], y_cuts[r + 1]
        xc = [0]
        for c in range(1, cols):
            nom = int(round(sw * c / cols))
            lo, hi = max(1, nom - sw // 12), min(sw - 1, nom + sw // 12)
            best_x, best_nonkey = nom, 10**9
            for x in range(lo, hi + 1):
                nk = sum(1 for y in range(y0, y1, 2) if not is_key_color(*px[x, y], key_mode))
                if nk < best_nonkey or (nk == best_nonkey and abs(x - nom) < abs(best_x - nom)):
                    best_nonkey = nk
                    best_x = x
            xc.append(best_x)
        xc.append(sw)
        row_x_cuts.append(xc)

    return y_cuts, row_x_cuts


def extract_raw_crop(sheet_rgb, box, key_mode="green"):
    """Remove chroma-key background + fringe from a cell box and return tight RGBA crop."""
    cell = sheet_rgb.crop(box)
    w, h = cell.size
    px = list(cell.getdata())
    alpha = [255] * (w * h)

    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            idx = y * w + x
            if is_key_color(*px[idx], key_mode):
                alpha[idx] = 0
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            idx = y * w + x
            if alpha[idx] and is_key_color(*px[idx], key_mode):
                alpha[idx] = 0
                q.append((x, y))
    while q:
        cx, cy = q.popleft()
        for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            nx, ny = cx + dx, cy + dy
            if 0 <= nx < w and 0 <= ny < h:
                nidx = ny * w + nx
                if alpha[nidx] and is_key_color(*px[nidx], key_mode):
                    alpha[nidx] = 0
                    q.append((nx, ny))

    # Trapped interior pure chroma-key holes (between legs/arms)
    for i, (r, g, b) in enumerate(px):
        if alpha[i] and g > 185 and r < 95 and b < 95:
            alpha[i] = 0

    px_mut = list(px)
    for _pass in range(2):
        to_erase, to_ink = [], []
        for y in range(h):
            row_off = y * w
            for x in range(w):
                idx = row_off + x
                if alpha[idx] == 0:
                    continue
                if ((x > 0 and alpha[idx - 1] == 0) or
                    (x + 1 < w and alpha[idx + 1] == 0) or
                    (y > 0 and alpha[idx - w] == 0) or
                    (y + 1 < h and alpha[idx + w] == 0)):
                    r, g, b = px_mut[idx]
                    if is_fringe_color(r, g, b, key_mode):
                        lum = 0.299 * r + 0.587 * g + 0.114 * b
                        if lum > 95:
                            to_erase.append(idx)
                        else:
                            to_ink.append(idx)
        for idx in to_erase:
            alpha[idx] = 0
        for idx in to_ink:
            px_mut[idx] = (12, 8, 20)

    xs = [i % w for i, a in enumerate(alpha) if a > 0]
    ys = [i // w for i, a in enumerate(alpha) if a > 0]
    if not xs:
        raise RuntimeError(f"Empty cell for box {box}")
    x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)

    rgba_im = Image.new("RGBA", (w, h))
    rgba_im.putdata([(r, g, b, a) for (r, g, b), a in zip(px_mut, alpha)])
    return rgba_im.crop((x0, y0, x1 + 1, y1 + 1))


def load_sheet_crops(filename):
    im = Image.open(os.path.join(SRC_DIR, filename)).convert("RGB")
    y_cuts, row_x_cuts = find_split_cuts(im, cols=4, rows=2, key_mode="green")
    crops = {}
    for r in range(2):
        for c in range(4):
            box = (row_x_cuts[r][c], y_cuts[r], row_x_cuts[r][c + 1], y_cuts[r + 1])
            crops[(r, c)] = extract_raw_crop(im, box, key_mode="green")
    return crops


def scale_and_quantize(crop_im, scale, pal_rgb, max_w=76, max_h=46):
    cw, ch = crop_im.size
    nw = max(6, int(round(cw * scale)))
    nh = max(6, int(round(ch * scale)))
    if nw > max_w:
        s2 = max_w / float(cw)
        nw = max_w
        nh = max(6, int(round(ch * s2)))
    if nh > max_h:
        s2 = max_h / float(ch)
        nh = max_h
        nw = max(6, int(round(cw * s2)))
    resized = crop_im.resize((nw, nh), Image.Resampling.NEAREST)
    rdata = list(resized.getdata())
    resized.putdata([(0, 0, 0, 0) if a < 128 else (r, g, b, 255) for (r, g, b, a) in rdata])
    rows = quantize_to_palette16(resized, pal_rgb, add_ink_outline=True)

    # Top-pad to an even allowed canvas height in {40, 42, 44, 46, 48} so feet stay on bottom row
    h = len(rows)
    w = len(rows[0])
    target_h = 40 if h <= 40 else min(48, h + (h % 2))
    if target_h > h:
        pad = ["." * w] * (target_h - h)
        rows = pad + rows
    return rows


def body_anchor_x(rows):
    """Compute horizontal body center excluding G/Y VFX pixels so shadow stays under KURO."""
    xs = []
    for row in rows:
        for x, ch in enumerate(row):
            if ch not in (".", "G", "Y"):
                xs.append(x)
    if not xs:
        return len(rows[0]) // 2
    return int(round(sum(xs) / float(len(xs))))


def make_frame(rows, frames, active=False, cancel=False, vx=0.0, vz=0.0, armor=False, hitbox=None):
    fr = {
        "frames": frames,
        "anchor_x": body_anchor_x(rows),
        "rows": rows,
    }
    if active:
        fr["active"] = True
    if cancel:
        fr["cancel"] = True
    if vx != 0.0:
        fr["vx"] = vx
    if vz != 0.0:
        fr["vz"] = vz
    if armor:
        fr["armor"] = True
    if hitbox is not None:
        fr["hitbox"] = hitbox
    return fr


def main():
    pal_rgb = load_char_palette("CHAR_KURO")

    basics = load_sheet_crops("kuro_sheet_basics.jpg")
    sigs = load_sheet_crops("kuro_sheet_sigs.jpg")
    skills = load_sheet_crops("kuro_sheet_skills.jpg")

    # Uniform scale anchored to KURO's standing idle pose = 38px (+2px outline = 40px)
    idle_h = basics[(0, 0)].size[1]
    base_scale = 38.0 / float(idle_h)
    print(f"Idle crop height = {idle_h}px -> uniform scale = {base_scale:.5f}")

    # Quantize all 24 unique poses at uniform body scale
    P = {}
    for k, crop in basics.items():
        P[f"b_{k[0]}_{k[1]}"] = scale_and_quantize(crop, base_scale, pal_rgb)
    for k, crop in sigs.items():
        P[f"g_{k[0]}_{k[1]}"] = scale_and_quantize(crop, base_scale, pal_rgb)
    for k, crop in skills.items():
        P[f"s_{k[0]}_{k[1]}"] = scale_and_quantize(crop, base_scale, pal_rgb)

    for name, rows in P.items():
        print(f"  {name:8s}: {len(rows[0]):2d}x{len(rows):2d} anchor_x={body_anchor_x(rows)}")

    # Pose aliases for readability:
    # Basics:
    #   b_0_0 = Idle combat stance
    #   b_0_1 = Low coiled claw windup
    #   b_0_2 = Forward claw rake slash (violet arc)
    #   b_0_3 = High backhand claw slash (violet trail)
    #   b_1_0 = Crossed-arms double-claw windup (violet fists)
    #   b_1_1 = Twin X-Rend cross-slash (glowing X)
    #   b_1_2 = Driving Knee Crush lunge
    #   b_1_3 = Mid-air diagonal diving claw slash
    # Sigs:
    #   g_0_0 = Dark Hook crouch charge (violet orb near floor)
    #   g_0_1 = Dark Hook ground flame wave release
    #   g_0_2 = Oni Blaze deep coil crouch (violet sparks)
    #   g_0_3 = Oni Blaze soaring rising flame uppercut
    #   g_1_0 = Dusk Moon predatory forward sprint dash
    #   g_1_1 = Dusk Moon outstretched glowing claw grab
    #   g_1_2 = Dusk Moon fierce ground slam flame eruption
    #   g_1_3 = Gale Slide low sliding kick
    # Skills:
    #   s_0_0 = Blitz Rush rapid flurry strike
    #   s_0_1 = Meteor Drop diving heel-drop
    #   s_0_2 = Heavy ground stomp impact landing (twin shockwaves)
    #   s_0_3 = Shatter Palm hip-charge windup
    #   s_1_0 = Shatter Palm explosive shockwave blast
    #   s_1_1 = Air Barrage mid-air claw & kick flurry
    #   s_1_2 = Earth Stomp high raised boot windup
    #   s_1_3 = Shadow Step crouched evade / vanish dash

    anims = [
        # --- BASICS (5) ---
        {
            "anim_id": "kuro_r1_rake",
            "character": "CHAR_KURO",
            "family": "FAM_UNARMED",
            "category": "R1",
            "context": "GROUND",
            "hit_outcome": "FLINCH",
            "dmg": 8,
            "poise": 8,
            "hitstop": 3,
            "hitbox": {"x": 8, "y": -28, "w": 24, "h": 20},
            "frames": [
                make_frame(P["b_0_1"], 3, vx=0.6),
                make_frame(P["b_0_2"], 4, active=True, vx=1.6),
                make_frame(P["b_0_0"], 4, cancel=True),
            ],
        },
        {
            "anim_id": "kuro_r1_backclaw",
            "character": "CHAR_KURO",
            "family": "FAM_UNARMED",
            "category": "R1",
            "context": "GROUND",
            "hit_outcome": "FLINCH",
            "dmg": 10,
            "poise": 11,
            "hitstop": 4,
            "hitbox": {"x": 8, "y": -32, "w": 24, "h": 22},
            "frames": [
                make_frame(P["b_0_1"], 4, vx=0.8),
                make_frame(P["b_0_3"], 4, active=True, vx=1.8),
                make_frame(P["b_0_0"], 5, cancel=True),
            ],
        },
        {
            "anim_id": "kuro_r1_xrend",
            "character": "CHAR_KURO",
            "family": "FAM_UNARMED",
            "category": "R1",
            "context": "GROUND",
            "hit_outcome": "KNOCKDOWN",
            "dmg": 16,
            "poise": 22,
            "hitstop": 6,
            "hitbox": {"x": 4, "y": -34, "w": 30, "h": 26},
            "frames": [
                make_frame(P["b_1_0"], 6, vx=0.5),
                make_frame(P["b_1_1"], 6, active=True, vx=1.4),
                make_frame(P["b_0_1"], 5),
                make_frame(P["b_0_0"], 5, cancel=True),
            ],
        },
        {
            "anim_id": "kuro_r2_knee_crush",
            "character": "CHAR_KURO",
            "family": "FAM_UNARMED",
            "category": "R2",
            "context": "GROUND",
            "hit_outcome": "STUN",
            "dmg": 18,
            "poise": 26,
            "hitstop": 6,
            "hitbox": {"x": 8, "y": -26, "w": 24, "h": 20},
            "frames": [
                make_frame(P["b_0_1"], 6, vx=0.4),
                make_frame(P["b_1_2"], 6, active=True, vx=2.6, armor=True),
                make_frame(P["b_0_0"], 7, cancel=True),
            ],
        },
        {
            "anim_id": "kuro_air_claw",
            "character": "CHAR_KURO",
            "family": "FAM_UNARMED",
            "category": "Air",
            "context": "AIR_ONLY",
            "hit_outcome": "FLINCH",
            "dmg": 12,
            "poise": 14,
            "hitstop": 4,
            "hitbox": {"x": 6, "y": -24, "w": 24, "h": 20},
            "frames": [
                make_frame(P["b_1_0"], 3, vx=0.8),
                make_frame(P["b_1_3"], 7, active=True, vx=1.6, vz=-0.6),
                make_frame(P["b_0_0"], 5, cancel=True),
            ],
        },

        # --- CHARACTER SIGNATURES (3) ---
        {
            "anim_id": "kuro_sig_dark_hook",
            "character": "CHAR_KURO",
            "family": "FAM_UNARMED",
            "category": "Signature",
            "context": "GROUND",
            "hit_outcome": "FLINCH",
            "dmg": 16,
            "poise": 18,
            "hitstop": 4,
            "hitbox": {"x": 10, "y": -18, "w": 36, "h": 18},
            "frames": [
                make_frame(P["g_0_0"], 7, vx=0.3),
                make_frame(P["g_0_1"], 8, active=True, vx=1.0),
                make_frame(P["b_0_1"], 5),
                make_frame(P["b_0_0"], 5, cancel=True),
            ],
        },
        {
            "anim_id": "kuro_sig_oni_blaze",
            "character": "CHAR_KURO",
            "family": "FAM_UNARMED",
            "category": "Signature",
            "context": "GROUND",
            "hit_outcome": "LAUNCH",
            "dmg": 24,
            "poise": 34,
            "hitstop": 7,
            "hitbox": {"x": 4, "y": -48, "w": 24, "h": 42},
            "frames": [
                make_frame(P["g_0_2"], 6, armor=True),
                make_frame(P["g_0_3"], 9, active=True, vx=1.4, vz=4.4, armor=True),
                make_frame(P["b_1_3"], 6, vx=0.4, vz=-1.2),
                make_frame(P["b_0_0"], 6, cancel=True),
            ],
        },
        {
            "anim_id": "kuro_sig_dusk_moon",
            "character": "CHAR_KURO",
            "family": "FAM_UNARMED",
            "category": "Signature",
            "context": "GROUND",
            "hit_outcome": "KNOCKDOWN",
            "dmg": 28,
            "poise": 40,
            "hitstop": 8,
            "hitbox": {"x": 8, "y": -32, "w": 34, "h": 30},
            "frames": [
                make_frame(P["g_1_0"], 6, vx=3.2),
                make_frame(P["g_1_1"], 5, active=True, vx=2.0, armor=True,
                           hitbox={"x": 8, "y": -30, "w": 24, "h": 20}),
                make_frame(P["g_1_2"], 8, active=True, vx=0.6, armor=True,
                           hitbox={"x": 8, "y": -36, "w": 36, "h": 36}),
                make_frame(P["b_0_1"], 6),
                make_frame(P["b_0_0"], 5, cancel=True),
            ],
        },

        # --- FAM_UNARMED FAMILY SKILLS (7) ---
        {
            "anim_id": "kuro_sk_blitz",
            "character": "CHAR_KURO",
            "family": "FAM_UNARMED",
            "category": "Skill",
            "context": "GROUND",
            "hit_outcome": "FLINCH",
            "dmg": 7,
            "poise": 9,
            "hitstop": 2,
            "hitbox": {"x": 8, "y": -28, "w": 24, "h": 20},
            "frames": [
                make_frame(P["g_1_0"], 3, vx=2.8),
                make_frame(P["s_0_0"], 4, active=True, vx=2.2),
                make_frame(P["b_0_2"], 4, active=True, vx=2.0),
                make_frame(P["b_0_3"], 4, active=True, vx=1.8),
                make_frame(P["b_0_0"], 5, cancel=True),
            ],
        },
        {
            "anim_id": "kuro_sk_meteor_drop",
            "character": "CHAR_KURO",
            "family": "FAM_UNARMED",
            "category": "Skill",
            "context": "AIR_ONLY",
            "hit_outcome": "KNOCKDOWN",
            "dmg": 22,
            "poise": 30,
            "hitstop": 7,
            "hitbox": {"x": -4, "y": -22, "w": 36, "h": 22},
            "frames": [
                make_frame(P["s_0_1"], 8, active=True, vx=2.4, vz=-3.6, armor=True,
                           hitbox={"x": 4, "y": -20, "w": 24, "h": 20}),
                make_frame(P["s_0_2"], 7, active=True, armor=True,
                           hitbox={"x": -14, "y": -18, "w": 46, "h": 18}),
                make_frame(P["b_0_0"], 6, cancel=True),
            ],
        },
        {
            "anim_id": "kuro_sk_shadow_step",
            "character": "CHAR_KURO",
            "family": "FAM_UNARMED",
            "category": "Skill",
            "context": "BOTH",
            "hit_outcome": "NONE",
            "dmg": 0,
            "poise": 0,
            "hitstop": 0,
            "hitbox": {"x": 0, "y": 0, "w": 0, "h": 0},
            "frames": [
                make_frame(P["s_1_3"], 5, vx=4.2, armor=True),
                make_frame(P["g_1_0"], 5, vx=3.6, armor=True),
                make_frame(P["b_0_0"], 4, cancel=True),
            ],
        },
        {
            "anim_id": "kuro_sk_shatter_palm",
            "character": "CHAR_KURO",
            "family": "FAM_UNARMED",
            "category": "Skill",
            "context": "GROUND",
            "hit_outcome": "GUARD_BREAK",
            "dmg": 22,
            "poise": 45,
            "hitstop": 8,
            "hitbox": {"x": 8, "y": -30, "w": 32, "h": 24},
            "frames": [
                make_frame(P["s_0_3"], 8, armor=True),
                make_frame(P["s_1_0"], 7, active=True, vx=1.6, armor=True),
                make_frame(P["b_0_1"], 5),
                make_frame(P["b_0_0"], 5, cancel=True),
            ],
        },
        {
            "anim_id": "kuro_sk_gale_slide",
            "character": "CHAR_KURO",
            "family": "FAM_UNARMED",
            "category": "Skill",
            "context": "GROUND",
            "hit_outcome": "TRIP",
            "dmg": 14,
            "poise": 20,
            "hitstop": 4,
            "hitbox": {"x": 6, "y": -14, "w": 30, "h": 14},
            "frames": [
                make_frame(P["s_1_3"], 4, vx=2.6),
                make_frame(P["g_1_3"], 8, active=True, vx=3.4),
                make_frame(P["b_0_1"], 5, vx=0.6),
                make_frame(P["b_0_0"], 5, cancel=True),
            ],
        },
        {
            "anim_id": "kuro_sk_air_barrage",
            "character": "CHAR_KURO",
            "family": "FAM_UNARMED",
            "category": "Skill",
            "context": "AIR_ONLY",
            "hit_outcome": "FLINCH",
            "dmg": 8,
            "poise": 10,
            "hitstop": 3,
            "hitbox": {"x": 6, "y": -28, "w": 26, "h": 24},
            "frames": [
                make_frame(P["b_1_3"], 4, active=True, vx=1.0, vz=0.2),
                make_frame(P["s_1_1"], 5, active=True, vx=1.2, vz=0.2),
                make_frame(P["b_1_3"], 4, active=True, vx=1.0, vz=-0.4),
                make_frame(P["b_0_0"], 5, cancel=True),
            ],
        },
        {
            "anim_id": "kuro_sk_earth_stomp",
            "character": "CHAR_KURO",
            "family": "FAM_UNARMED",
            "category": "Skill",
            "context": "GROUND",
            "hit_outcome": "KNOCKDOWN",
            "dmg": 20,
            "poise": 35,
            "hitstop": 7,
            "hitbox": {"x": -14, "y": -18, "w": 46, "h": 18},
            "frames": [
                make_frame(P["s_1_2"], 8, armor=True),
                make_frame(P["s_0_2"], 7, active=True, armor=True),
                make_frame(P["b_0_1"], 5),
                make_frame(P["b_0_0"], 5, cancel=True),
            ],
        },
    ]

    os.makedirs(ANIMS_DIR, exist_ok=True)
    for anim in anims:
        out_path = os.path.join(ANIMS_DIR, f"{anim['anim_id']}.json")
        with open(out_path, "w", encoding="utf-8") as f:
            json.dump(anim, f, indent=2)
    print(f"Wrote {len(anims)} KURO animations to {ANIMS_DIR}")


if __name__ == "__main__":
    main()
