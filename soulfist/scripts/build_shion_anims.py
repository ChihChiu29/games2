#!/usr/bin/env python3
"""
Build SHION 16-color indexed animations from the three Nano Banana 4x2 sprite sheets
(shion_sheet_basics.jpg, shion_sheet_sigs.jpg, shion_sheet_skills.jpg).

Guarantees:
  1. Valley-aware cell splitting (never clips slash VFX at fixed sw//4 boundaries).
  2. Uniform body scale anchored to SHION's standing idle pose = 38px (+2px ink
     outline = 40px), keeping proportions 100% consistent across leaps & crouches.
  3. Automatic body-only anchor_x (excludes G/Y VFX pixels) so the ground shadow
     stays locked under SHION's center of mass.
"""
import json
import os
from PIL import Image

from import_sheet import load_char_palette
from build_kuro_anims import (
    ANIMS_DIR,
    load_sheet_crops,
    scale_and_quantize,
    body_anchor_x,
    make_frame,
)
from build_kai_anims import render_contact_sheet


def main():
    pal_rgb = load_char_palette("CHAR_SHION")

    basics = load_sheet_crops("shion_sheet_basics.jpg")
    sigs = load_sheet_crops("shion_sheet_sigs.jpg")
    skills = load_sheet_crops("shion_sheet_skills.jpg")

    idle_h = basics[(0, 0)].size[1]
    base_scale = 38.0 / float(idle_h)
    print(f"SHION Idle crop height = {idle_h}px -> uniform scale = {base_scale:.5f}")

    P = {}
    for k, crop in basics.items():
        P[f"b_{k[0]}_{k[1]}"] = scale_and_quantize(crop, base_scale, pal_rgb)
    for k, crop in sigs.items():
        P[f"g_{k[0]}_{k[1]}"] = scale_and_quantize(crop, base_scale, pal_rgb)
    for k, crop in skills.items():
        P[f"s_{k[0]}_{k[1]}"] = scale_and_quantize(crop, base_scale, pal_rgb)

    for name, rows in P.items():
        print(f"  {name:8s}: {len(rows[0]):2d}x{len(rows):2d} anchor_x={body_anchor_x(rows)}")

    # Pose map (v2 Chunky 3.5-head GBA Kurogami Standard):
    # Basics:
    #   b_0_0 = Standing iai idle
    #   b_0_1 = Low coiled iai draw windup (glint at hilt)
    #   b_0_2 = J1 Quick draw horizontal cyan smear slash
    #   b_0_3 = J2 Rising reverse diagonal cyan smear slash
    #   b_1_0 = J3 High overhead two-handed glowing windup
    #   b_1_1 = J3 Explosive downward overhead cleave finisher
    #   b_1_2 = Swift forward combat walk/glide stride
    #   b_1_3 = Mid-air jumping diagonal downward slash
    # Sigs:
    #   g_0_0 = Horizon Draw deep coiled iai crouch charge
    #   g_0_1 = Horizon Draw (横斩) wide horizontal cyan cleave
    #   g_0_2 = Tsubame Gaeshi (燕返) aerial flame leap windup
    #   g_0_3 = Tsubame Gaeshi (燕返) fiery flame-swallow dive-slash
    #   g_1_0 = Phantom Afterimage Dash startup
    #   g_1_1 = Phantom Afterimage Dash twin-X cut finish
    #   g_1_2 = Resheathing (Noto) flourish with sparkle
    #   g_1_3 = Samurai blade guard
    # Skills:
    #   s_0_0 = Calm Counter-Draw stance (golden-cyan ring)
    #   s_0_1 = Rising Crescent Uppercut Slash
    #   s_0_2 = Rapid Iai Multi-Slash Flurry (3 arcs)
    #   s_0_3 = Backstep Evade Slash
    #   s_1_0 = Super Moonlit Sever Focus Charge (glowing eyes + lightning)
    #   s_1_1 = Super Moonlit Sever full-extension huge crescent
    #   s_1_2 = Hit recoil stagger
    #   s_1_3 = Knocked down on ground

    anims = [
        # --- BASICS (Paired Coiled Windup -> Explosive Smear -> Follow-Through!) ---
        {
            "anim_id": "shion_r1_draw",
            "character": "CHAR_SHION",
            "family": "FAM_1H_BLADE",
            "category": "R1",
            "context": "GROUND",
            "hit_outcome": "FLINCH",
            "dmg": 9,
            "poise": 9,
            "hitstop": 3,
            "hitbox": {"x": 8, "y": -30, "w": 32, "h": 20},
            "frames": [
                make_frame(P["b_0_1"], 3, vx=0.6),
                make_frame(P["b_0_2"], 4, active=True, vx=1.6),
                make_frame(P["b_0_0"], 4, cancel=True),
            ],
        },
        {
            "anim_id": "shion_r1_return",
            "character": "CHAR_SHION",
            "family": "FAM_1H_BLADE",
            "category": "R1",
            "context": "GROUND",
            "hit_outcome": "FLINCH",
            "dmg": 11,
            "poise": 11,
            "hitstop": 4,
            "hitbox": {"x": 8, "y": -34, "w": 32, "h": 26},
            "frames": [
                make_frame(P["b_0_1"], 3, vx=0.8),
                make_frame(P["b_0_3"], 4, active=True, vx=1.8),
                make_frame(P["b_0_0"], 5, cancel=True),
            ],
        },
        {
            "anim_id": "shion_r1_flash_cut",
            "character": "CHAR_SHION",
            "family": "FAM_1H_BLADE",
            "category": "R1",
            "context": "GROUND",
            "hit_outcome": "KNOCKDOWN",
            "dmg": 15,
            "poise": 18,
            "hitstop": 5,
            "hitbox": {"x": 10, "y": -34, "w": 36, "h": 28},
            "frames": [
                make_frame(P["b_1_0"], 5, vx=0.8),
                make_frame(P["b_1_1"], 5, active=True, vx=2.2),
                make_frame(P["g_1_2"], 6, cancel=True),
            ],
        },
        {
            "anim_id": "shion_air_cut",
            "character": "CHAR_SHION",
            "family": "FAM_1H_BLADE",
            "category": "AIR",
            "context": "AIR_ONLY",
            "hit_outcome": "FLINCH",
            "dmg": 12,
            "poise": 12,
            "hitstop": 4,
            "hitbox": {"x": 8, "y": -28, "w": 32, "h": 26},
            "frames": [
                make_frame(P["g_0_2"], 2, vx=1.0),
                make_frame(P["b_1_3"], 7, active=True, vx=1.6),
                make_frame(P["b_0_0"], 4, cancel=True),
            ],
        },
        # --- SIGNATURE SPECIALS ---
        {
            "anim_id": "shion_sig_horizon_draw",
            "character": "CHAR_SHION",
            "family": "FAM_1H_BLADE",
            "category": "SIG",
            "context": "GROUND",
            "hit_outcome": "KNOCKDOWN",
            "dmg": 20,
            "poise": 26,
            "hitstop": 6,
            "hitbox": {"x": 10, "y": -30, "w": 46, "h": 22},
            "frames": [
                make_frame(P["g_0_0"], 5, vx=0.4),
                make_frame(P["g_0_1"], 6, active=True, vx=2.8),
                make_frame(P["g_1_2"], 6, cancel=True),
            ],
        },
        {
            "anim_id": "shion_sig_swallow",
            "character": "CHAR_SHION",
            "family": "FAM_1H_BLADE",
            "category": "SIG",
            "context": "GROUND",
            "hit_outcome": "LAUNCH",
            "dmg": 22,
            "poise": 28,
            "hitstop": 7,
            "hitbox": {"x": 8, "y": -40, "w": 38, "h": 38},
            "frames": [
                make_frame(P["g_0_2"], 5, vx=1.8, vz=4.2),
                make_frame(P["g_0_3"], 7, active=True, vx=2.4, vz=-1.2),
                make_frame(P["b_0_0"], 6, cancel=True),
            ],
        },
        {
            "anim_id": "shion_sig_phantom_step",
            "character": "CHAR_SHION",
            "family": "FAM_1H_BLADE",
            "category": "SIG",
            "context": "GROUND",
            "hit_outcome": "STUN",
            "dmg": 16,
            "poise": 20,
            "hitstop": 5,
            "hitbox": {"x": 6, "y": -30, "w": 40, "h": 22},
            "frames": [
                make_frame(P["g_1_0"], 4, vx=5.5),
                make_frame(P["g_1_1"], 5, active=True, vx=2.5),
                make_frame(P["g_1_2"], 6, cancel=True),
            ],
        },
        # --- ADDITIONAL POSES / SUPER / UTILITY ---
        {
            "anim_id": "shion_sk_rising_crescent",
            "character": "CHAR_SHION",
            "family": "FAM_1H_BLADE",
            "category": "SKILL",
            "context": "GROUND",
            "hit_outcome": "LAUNCH",
            "dmg": 16,
            "poise": 22,
            "hitstop": 5,
            "hitbox": {"x": 8, "y": -42, "w": 32, "h": 40},
            "frames": [
                make_frame(P["g_0_0"], 3, vx=0.6),
                make_frame(P["s_0_1"], 6, active=True, vx=1.2),
                make_frame(P["b_0_0"], 5, cancel=True),
            ],
        },
        {
            "anim_id": "shion_sk_backstep_slash",
            "character": "CHAR_SHION",
            "family": "FAM_1H_BLADE",
            "category": "SKILL",
            "context": "GROUND",
            "hit_outcome": "FLINCH",
            "dmg": 14,
            "poise": 16,
            "hitstop": 4,
            "hitbox": {"x": 10, "y": -32, "w": 36, "h": 24},
            "frames": [
                make_frame(P["s_0_3"], 6, active=True, vx=-3.0, vz=1.6),
                make_frame(P["b_0_0"], 5, cancel=True),
            ],
        },
        {
            "anim_id": "shion_sk_counter",
            "character": "CHAR_SHION",
            "family": "FAM_1H_BLADE",
            "category": "SKILL",
            "context": "GROUND",
            "hit_outcome": "STUN",
            "dmg": 18,
            "poise": 28,
            "hitstop": 6,
            "hitbox": {"x": 8, "y": -32, "w": 34, "h": 26},
            "frames": [
                make_frame(P["s_0_0"], 6, armor=True),
                make_frame(P["s_0_2"], 6, active=True, vx=1.5),
                make_frame(P["g_1_2"], 5, cancel=True),
            ],
        },
        {
            "anim_id": "shion_ult_moonlit",
            "character": "CHAR_SHION",
            "family": "FAM_1H_BLADE",
            "category": "SKILL",
            "context": "GROUND",
            "hit_outcome": "KNOCKDOWN",
            "dmg": 34,
            "poise": 46,
            "hitstop": 8,
            "hitbox": {"x": 10, "y": -38, "w": 48, "h": 34},
            "frames": [
                make_frame(P["s_1_0"], 6, armor=True),
                make_frame(P["s_0_2"], 4, active=True, armor=True, vx=2.0),
                make_frame(P["s_1_1"], 8, active=True, armor=True, vx=2.4),
                make_frame(P["g_1_2"], 7, cancel=True),
            ],
        },
    ]

    os.makedirs(ANIMS_DIR, exist_ok=True)
    for anim in anims:
        out_path = os.path.join(ANIMS_DIR, f"{anim['anim_id']}.json")
        with open(out_path, "w", encoding="utf-8") as f:
            json.dump(anim, f, indent=2)
    print(f"Wrote {len(anims)} SHION anim JSONs to {ANIMS_DIR}")

    render_contact_sheet(P, pal_rgb, "/tmp/shion_contact.png")
    print("Saved SHION contact sheet to /tmp/shion_contact.png")


if __name__ == "__main__":
    main()
