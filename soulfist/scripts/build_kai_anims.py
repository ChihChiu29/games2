#!/usr/bin/env python3
"""
Build KAI 16-color indexed animations from the three Nano Banana 4x2 sprite sheets
(kai_sheet_basics.jpg, kai_sheet_sigs.jpg, kai_sheet_skills.jpg).

Guarantees:
  1. Valley-aware cell splitting (never clips VFX at fixed sw//4 boundaries).
  2. Uniform body scale anchored to KAI's standing idle pose = 38px (+2px ink
     outline = 40px), so crouches don't inflate and rising Shoryuken doesn't shrink.
  3. Automatic body-only anchor_x (excludes G/Y VFX pixels) so the ground shadow
     stays locked under KAI's center of mass.
"""
import json
import os
from PIL import Image

from import_sheet import load_char_palette
from build_kuro_anims import (
    ANIMS_DIR,
    SRC_DIR,
    find_split_cuts,
    extract_raw_crop,
    load_sheet_crops,
    scale_and_quantize,
    body_anchor_x,
    make_frame,
)


def render_contact_sheet(poses, pal_rgb, out_path):
    """Render all 24 quantized poses to a 4x6 preview PNG for visual QA."""
    scale = 3
    cell_w, cell_h = 80 * scale, 52 * scale
    cols, rows_n = 4, 6
    canvas = Image.new("RGB", (cols * cell_w, rows_n * cell_h), (24, 24, 34))
    items = list(poses.items())
    for idx, (name, rows) in enumerate(items):
        r, c = divmod(idx, cols)
        ox, oy = c * cell_w, r * cell_h
        sh = len(rows)
        sw = len(rows[0])
        dx = ox + (cell_w - sw * scale) // 2
        dy = oy + cell_h - sh * scale - 4
        for py, row in enumerate(rows):
            for px, ch in enumerate(row):
                if ch == ".":
                    continue
                rgb = pal_rgb.get(ch, (255, 0, 255))
                for sy in range(scale):
                    for sx in range(scale):
                        canvas.putpixel((dx + px * scale + sx, dy + py * scale + sy), rgb)
    canvas.save(out_path)


def main():
    pal_rgb = load_char_palette("CHAR_KAI")

    basics = load_sheet_crops("kai_sheet_basics.jpg")
    sigs = load_sheet_crops("kai_sheet_sigs.jpg")
    # For kai_sheet_skills.jpg, s_1_1's Shinku Hadouken fireball extends past sw//2,
    # so find the clean green valley between the fireball and knocked-down KAI (s_1_2).
    sk_im = Image.open(os.path.join(SRC_DIR, "kai_sheet_skills.jpg")).convert("RGB")
    y_cuts, row_x_cuts = find_split_cuts(sk_im, cols=4, rows=2, key_mode="green")
    sw, sh = sk_im.size
    y0, y1 = y_cuts[1], y_cuts[2]
    skills = {}
    for r in range(2):
        for c in range(4):
            if (r, c) == (1, 1):
                # Include full Shinku Hadouken fireball extending to 58% width,
                # while masking out knocked-down KAI's head in the lower-right corner.
                x0, x1 = row_x_cuts[1][1], int(sw * 0.58)
                sub = sk_im.crop((x0, y0, x1, y1)).copy()
                spx = sub.load()
                cut_x = int(sw * 0.50) - x0
                cut_y = int((y1 - y0) * 0.68)
                for yy in range(cut_y, y1 - y0):
                    for xx in range(max(0, cut_x), x1 - x0):
                        spx[xx, yy] = (0, 255, 0)
                skills[(1, 1)] = extract_raw_crop(sub, (0, 0, sub.size[0], sub.size[1]), key_mode="green")
            elif (r, c) == (1, 2):
                # Knocked-down KAI sits in the lower half; mask out overhanging fireball above.
                x0, x1 = int(sw * 0.50), row_x_cuts[1][3]
                sub = sk_im.crop((x0, y0, x1, y1)).copy()
                spx = sub.load()
                cut_y = int((y1 - y0) * 0.62)
                for yy in range(0, cut_y):
                    for xx in range(0, x1 - x0):
                        spx[xx, yy] = (0, 255, 0)
                skills[(1, 2)] = extract_raw_crop(sub, (0, 0, sub.size[0], sub.size[1]), key_mode="green")
            else:
                box = (row_x_cuts[r][c], y_cuts[r], row_x_cuts[r][c + 1], y_cuts[r + 1])
                skills[(r, c)] = extract_raw_crop(sk_im, box, key_mode="green")

    idle_h = basics[(0, 0)].size[1]
    base_scale = 38.0 / float(idle_h)
    print(f"KAI Idle crop height = {idle_h}px -> uniform scale = {base_scale:.5f}")

    P = {}
    for k, crop in basics.items():
        P[f"b_{k[0]}_{k[1]}"] = scale_and_quantize(crop, base_scale, pal_rgb)
    for k, crop in sigs.items():
        rows = scale_and_quantize(crop, base_scale, pal_rgb)
        if len(rows[0]) < 24:
            pad_l = (24 - len(rows[0])) // 2
            pad_r = 24 - len(rows[0]) - pad_l
            rows = ["." * pad_l + r + "." * pad_r for r in rows]
        P[f"g_{k[0]}_{k[1]}"] = rows
    for k, crop in skills.items():
        P[f"s_{k[0]}_{k[1]}"] = scale_and_quantize(crop, base_scale, pal_rgb)

    for name, rows in P.items():
        print(f"  {name:8s}: {len(rows[0]):2d}x{len(rows):2d} anchor_x={body_anchor_x(rows)}")

    # Pose map:
    # Basics:
    #   b_0_0 = Idle stance
    #   b_0_1 = Walk step 1
    #   b_0_2 = Walk step 2
    #   b_0_3 = Lead jab
    #   b_1_0 = Heavy reverse straight punch
    #   b_1_1 = High karate roundhouse kick
    #   b_1_2 = Mid-air flying jump kick
    #   b_1_3 = Hit recoil
    # Sigs:
    #   g_0_0 = Hadouken charge crouch
    #   g_0_1 = Hadouken release
    #   g_0_2 = Shoryuken coil crouch
    #   g_0_3 = Shoryuken rising dragon apex
    #   g_1_0 = Hurricane Kick startup leap
    #   g_1_1 = Hurricane Kick spin A (right leg)
    #   g_1_2 = Hurricane Kick spin B (back/opposite)
    #   g_1_3 = Karate guard block
    # Skills:
    #   s_0_0 = Heavy Mule Kick (Sokuto)
    #   s_0_1 = Overhead Axe Kick
    #   s_0_2 = Chi Parry stance
    #   s_0_3 = High-speed forward dash lunge
    #   s_1_0 = Super Chi Overcharge aura
    #   s_1_1 = Super Shinku Hadouken cannon
    #   s_1_2 = Knocked down on ground
    #   s_1_3 = Victory stance

    anims = [
        # --- BASICS ---
        {
            "anim_id": "kai_r1_jab",
            "character": "CHAR_KAI",
            "family": "FAM_UNARMED",
            "category": "R1",
            "context": "GROUND",
            "hit_outcome": "FLINCH",
            "dmg": 8,
            "poise": 10,
            "hitstop": 3,
            "hitbox": {"x": 8, "y": -30, "w": 24, "h": 18},
            "frames": [
                make_frame(P["b_0_0"], 2, vx=0.4),
                make_frame(P["b_0_3"], 4, active=True, vx=1.2),
                make_frame(P["b_0_0"], 4, cancel=True),
            ],
        },
        {
            "anim_id": "kai_r1_cross",
            "character": "CHAR_KAI",
            "family": "FAM_UNARMED",
            "category": "R1",
            "context": "GROUND",
            "hit_outcome": "FLINCH",
            "dmg": 11,
            "poise": 14,
            "hitstop": 4,
            "hitbox": {"x": 8, "y": -30, "w": 26, "h": 18},
            "frames": [
                make_frame(P["b_0_1"], 3, vx=0.8),
                make_frame(P["b_1_0"], 4, active=True, vx=1.8),
                make_frame(P["b_0_0"], 5, cancel=True),
            ],
        },
        {
            "anim_id": "kai_r1_uppercut",
            "character": "CHAR_KAI",
            "family": "FAM_UNARMED",
            "category": "R1",
            "context": "GROUND",
            "hit_outcome": "KNOCKDOWN",
            "dmg": 15,
            "poise": 22,
            "hitstop": 6,
            "hitbox": {"x": 8, "y": -34, "w": 28, "h": 24},
            "frames": [
                make_frame(P["b_0_2"], 4, vx=0.6),
                make_frame(P["b_1_1"], 5, active=True, vx=2.0),
                make_frame(P["b_0_0"], 6, cancel=True),
            ],
        },
        {
            "anim_id": "kai_r2_sidekick",
            "character": "CHAR_KAI",
            "family": "FAM_UNARMED",
            "category": "R2",
            "context": "GROUND",
            "hit_outcome": "KNOCKDOWN",
            "dmg": 18,
            "poise": 30,
            "hitstop": 7,
            "hitbox": {"x": 10, "y": -30, "w": 32, "h": 20},
            "frames": [
                make_frame(P["s_0_3"], 4, vx=1.6),
                make_frame(P["s_0_0"], 6, active=True, vx=2.2),
                make_frame(P["b_0_0"], 7, cancel=True),
            ],
        },
        {
            "anim_id": "kai_air_kick",
            "character": "CHAR_KAI",
            "family": "FAM_UNARMED",
            "category": "AIR",
            "context": "AIR_ONLY",
            "hit_outcome": "FLINCH",
            "dmg": 12,
            "poise": 14,
            "hitstop": 4,
            "hitbox": {"x": 6, "y": -26, "w": 28, "h": 22},
            "frames": [
                make_frame(P["g_1_0"], 2, vx=1.0),
                make_frame(P["b_1_2"], 8, active=True, vx=1.6),
                make_frame(P["b_0_0"], 4, cancel=True),
            ],
        },
        # --- SIGNATURE SPECIALS ---
        {
            "anim_id": "kai_sig_hadou",
            "character": "CHAR_KAI",
            "family": "FAM_UNARMED",
            "category": "SIG",
            "context": "GROUND",
            "hit_outcome": "FLINCH",
            "dmg": 16,
            "poise": 18,
            "hitstop": 5,
            "hitbox": {"x": 12, "y": -30, "w": 34, "h": 22},
            "frames": [
                make_frame(P["g_0_0"], 5, vx=0.0),
                make_frame(P["g_0_1"], 7, active=True, vx=0.6),
                make_frame(P["b_0_0"], 6, cancel=True),
            ],
        },
        {
            "anim_id": "kai_sig_shoryu",
            "character": "CHAR_KAI",
            "family": "FAM_UNARMED",
            "category": "SIG",
            "context": "GROUND",
            "hit_outcome": "LAUNCH",
            "dmg": 22,
            "poise": 32,
            "hitstop": 7,
            "hitbox": {"x": 6, "y": -44, "w": 26, "h": 42},
            "frames": [
                make_frame(P["g_0_2"], 4, armor=True, vx=0.8),
                make_frame(P["g_0_3"], 8, active=True, armor=True, vx=1.6, vz=4.8),
                make_frame(P["b_0_0"], 7, cancel=True),
            ],
        },
        {
            "anim_id": "kai_sig_hurricane",
            "character": "CHAR_KAI",
            "family": "FAM_UNARMED",
            "category": "SIG",
            "context": "GROUND",
            "hit_outcome": "KNOCKDOWN",
            "dmg": 14,
            "poise": 20,
            "hitstop": 4,
            "hitbox": {"x": -10, "y": -32, "w": 46, "h": 24},
            "frames": [
                make_frame(P["g_1_0"], 3, vx=2.2, vz=2.2),
                make_frame(P["g_1_1"], 4, active=True, vx=3.2),
                make_frame(P["g_1_2"], 4, active=True, vx=3.2),
                make_frame(P["g_1_1"], 4, active=True, vx=3.0),
                make_frame(P["g_1_2"], 4, active=True, vx=2.4),
                make_frame(P["b_0_0"], 5, cancel=True),
            ],
        },
        # --- ADDITIONAL POSES / SUPER / UTILITY ---
        {
            "anim_id": "kai_sk_axe_kick",
            "character": "CHAR_KAI",
            "family": "FAM_UNARMED",
            "category": "SKILL",
            "context": "GROUND",
            "hit_outcome": "STUN",
            "dmg": 18,
            "poise": 35,
            "hitstop": 6,
            "hitbox": {"x": 8, "y": -36, "w": 28, "h": 34},
            "frames": [
                make_frame(P["b_1_1"], 4, vx=1.2),
                make_frame(P["s_0_1"], 6, active=True, vx=1.6),
                make_frame(P["b_0_0"], 6, cancel=True),
            ],
        },
        {
            "anim_id": "kai_sk_parry",
            "character": "CHAR_KAI",
            "family": "FAM_UNARMED",
            "category": "SKILL",
            "context": "GROUND",
            "hit_outcome": "STUN",
            "dmg": 10,
            "poise": 30,
            "hitstop": 6,
            "hitbox": {"x": 8, "y": -32, "w": 24, "h": 28},
            "frames": [
                make_frame(P["g_1_3"], 3, armor=True),
                make_frame(P["s_0_2"], 8, active=True, armor=True),
                make_frame(P["b_0_0"], 5, cancel=True),
            ],
        },
        {
            "anim_id": "kai_ult_shinku",
            "character": "CHAR_KAI",
            "family": "FAM_UNARMED",
            "category": "SKILL",
            "context": "GROUND",
            "hit_outcome": "KNOCKDOWN",
            "dmg": 32,
            "poise": 45,
            "hitstop": 8,
            "hitbox": {"x": 14, "y": -32, "w": 44, "h": 26},
            "frames": [
                make_frame(P["s_1_0"], 6, armor=True),
                make_frame(P["g_0_0"], 4, armor=True),
                make_frame(P["s_1_1"], 10, active=True, armor=True, vx=0.4),
                make_frame(P["b_0_0"], 8, cancel=True),
            ],
        },
    ]

    os.makedirs(ANIMS_DIR, exist_ok=True)
    for anim in anims:
        out_path = os.path.join(ANIMS_DIR, f"{anim['anim_id']}.json")
        with open(out_path, "w", encoding="utf-8") as f:
            json.dump(anim, f, indent=2)
    print(f"Wrote {len(anims)} KAI anim JSONs to {ANIMS_DIR}")

    render_contact_sheet(P, pal_rgb, "/tmp/kai_contact.png")
    print("Saved KAI contact sheet to /tmp/kai_contact.png")


if __name__ == "__main__":
    main()
