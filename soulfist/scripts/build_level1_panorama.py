#!/usr/bin/env python3
"""
Stitch the 6 edge-anchored Level 1 strips into ONE seamless continuous panorama
(`data/level1_panels/level1_panorama.png`) plus the far parallax skyline
(`data/level1_panels/skyline_far.png`) using pure PIL (zero numpy dependency).
"""
import os
import json
from PIL import Image, ImageChops

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC_DIR = os.path.join(ROOT, "assets_src", "level1_panels")
OUT_DIR = os.path.join(ROOT, "data", "level1_panels")

STRIPS = [
    ("seg1_alley", "seg1_alley.jpg"),
    ("seg2_stairs_up", "seg2_stairs_up.jpg"),
    ("seg3_ramp_down", "seg3_ramp_down.jpg"),
    ("seg4_freight_deck", "seg4_freight_deck.jpg"),
    ("seg5_skybridge", "seg5_skybridge.jpg"),
    ("seg6_sanctum", "seg6_sanctum.jpg"),
]

TARGET_H = 236  # 1x GBA-scale world height (1344x756 -> 420x236 per strip)


def find_best_overlap(left_im, right_im, nominal=295, search_radius=60):
    """Find overlap width (px) in high-res space minimizing MAE in the anchor band."""
    # Downsample 4x for fast matching
    w_s, h_s = 1344 // 4, 756 // 4
    l_s = left_im.resize((w_s, h_s), Image.Resampling.BILINEAR)
    r_s = right_im.resize((w_s, h_s), Image.Resampling.BILINEAR)
    nom_s = nominal // 4
    rad_s = max(4, search_radius // 4)
    best_ov_s = nom_s
    best_err = 1e18
    for ov_s in range(max(40, nom_s - rad_s), min(110, nom_s + rad_s) + 1):
        margin = max(3, ov_s // 8)
        a = l_s.crop((w_s - ov_s + margin, 0, w_s - margin, h_s))
        b = r_s.crop((margin, 0, ov_s - margin, h_s))
        diff = ImageChops.difference(a, b)
        hist = diff.histogram()
        # Mean absolute pixel error across R, G, B
        total_px = a.size[0] * a.size[1] * 3
        err = sum((i % 256) * c for i, c in enumerate(hist)) / float(total_px)
        if err < best_err:
            best_err = err
            best_ov_s = ov_s
    return best_ov_s * 4, best_err


def make_feather_mask(ov, h):
    """Create an 'L' mask (ov x h) ramping 0->255 across the middle 60% of ov."""
    mask = Image.new("L", (ov, h), 0)
    b0 = int(ov * 0.2)
    b1 = int(ov * 0.8)
    bw = max(1, b1 - b0)
    row = []
    for x in range(ov):
        if x < b0:
            row.append(0)
        elif x >= b1:
            row.append(255)
        else:
            row.append(int(round(255.0 * (x - b0) / bw)))
    strip_1px = Image.new("L", (ov, 1))
    strip_1px.putdata(row)
    return strip_1px.resize((ov, h), Image.Resampling.NEAREST)


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    imgs = []
    for name, fname in STRIPS:
        p = os.path.join(SRC_DIR, fname)
        im = Image.open(p).convert("RGB")
        if im.size != (1344, 756):
            im = im.resize((1344, 756), Image.Resampling.LANCZOS)
        imgs.append((name, im))

    overlaps = []
    for i in range(len(imgs) - 1):
        ov, err = find_best_overlap(imgs[i][1], imgs[i + 1][1], nominal=295, search_radius=60)
        overlaps.append((ov, err))
        print(f"Seam {imgs[i][0]} -> {imgs[i+1][0]}: overlap={ov}px (MAE={err:.2f})")

    starts = [0]
    for ov, _ in overlaps:
        starts.append(starts[-1] + 1344 - ov)
    total_w = starts[-1] + 1344
    h = 756

    pano_hi = Image.new("RGB", (total_w, h), (34, 37, 58))
    pano_hi.paste(imgs[0][1], (0, 0))

    for i in range(1, len(imgs)):
        x0 = starts[i]
        ov = overlaps[i - 1][0]
        im = imgs[i][1]
        mask = make_feather_mask(ov, h)
        # Paste feathered overlap band
        pano_hi.paste(im.crop((0, 0, ov, h)), (x0, 0), mask)
        # Paste remainder of strip cleanly
        pano_hi.paste(im.crop((ov, 0, 1344, h)), (x0 + ov, 0))

    scale = TARGET_H / float(h)
    out_w = int(round(total_w * scale))
    pano_lo = pano_hi.resize((out_w, TARGET_H), Image.Resampling.LANCZOS)
    out_pano_path = os.path.join(OUT_DIR, "level1_panorama.png")
    pano_lo.save(out_pano_path, optimize=True)

    # Save a 2x preview JPEG split into 2 halves for crisp visual seam audit
    half_w = out_w
    audit_left = "/home/chih/.gemini/antigravity-cli/brain/c8963405-a337-4736-bbd4-d03e402ebcbb/scratch/level1_pano_audit_1.jpg"
    audit_right = "/home/chih/.gemini/antigravity-cli/brain/c8963405-a337-4736-bbd4-d03e402ebcbb/scratch/level1_pano_audit_2.jpg"
    pano_2x = pano_hi.resize((out_w * 2, TARGET_H * 2), Image.Resampling.LANCZOS)
    pano_2x.crop((0, 0, half_w, TARGET_H * 2)).save(audit_left, quality=92)
    pano_2x.crop((half_w, 0, out_w * 2, TARGET_H * 2)).save(audit_right, quality=92)

    # Bake far skyline parallax layer
    sky_src = Image.open(os.path.join(SRC_DIR, "skyline_far.jpg")).convert("RGB")
    sky_lo = sky_src.resize((420, TARGET_H), Image.Resampling.LANCZOS)
    sky_out = os.path.join(OUT_DIR, "skyline_far.png")
    sky_lo.save(sky_out, optimize=True)

    print(f"\nBaked continuous panorama: {out_pano_path} ({out_w}x{TARGET_H})")
    print(f"Baked far skyline:         {sky_out} (420x{TARGET_H})")
    meta = {"world_w": out_w, "world_h": TARGET_H, "strips": []}
    for i, (name, _) in enumerate(STRIPS):
        sx = int(round(starts[i] * scale))
        ex = int(round((starts[i] + 1344) * scale))
        meta["strips"].append({"name": name, "x0": sx, "x1": ex})
        print(f"  {name:20s}: x={sx:4d} .. {ex:4d}")
    print(json.dumps(meta))


if __name__ == "__main__":
    main()
