#!/usr/bin/env python3
"""
Bake dedicated 4-frame run cycles for KURO, SHION, and KAI from their
1x4 chroma-green sheets (`kuro_run_sheet.jpg`, `shion_run_sheet.jpg`,
`kai_run_sheet.jpg`) into `assets_src/anims/{kuro,shion,kai}_run.json`.
"""
import json
import os
from PIL import Image

from import_sheet import load_char_palette, hex_to_rgb
from build_kuro_anims import (
    ROOT,
    SRC_DIR,
    ANIMS_DIR,
    find_split_cuts,
    extract_raw_crop,
    scale_and_quantize,
    body_anchor_x,
)

FIGHTERS = [
    ("CHAR_KURO",  "kuro_run_sheet.jpg",  38, "kuro_run"),
    ("CHAR_SHION", "shion_run_sheet.jpg", 38, "shion_run"),
    ("CHAR_KAI",   "kai_run_sheet.jpg",   38, "kai_run"),
]


def bake_run_sheet(char_id, sheet_fname, target_h, anim_name):
    sheet_path = os.path.join(SRC_DIR, sheet_fname)
    sheet_rgb = Image.open(sheet_path).convert("RGB")
    y_cuts, row_x_cuts = find_split_cuts(sheet_rgb, cols=4, rows=1, key_mode="green")
    y0, y1 = y_cuts[0], y_cuts[1]
    xc = row_x_cuts[0]

    pal_rgb = load_char_palette(char_id)
    pal_hex = {k: f"#{r:02x}{g:02x}{b:02x}" for k, (r, g, b) in pal_rgb.items()}

    raw_crops = []
    for c in range(4):
        crop = extract_raw_crop(sheet_rgb, (xc[c], y0, xc[c + 1], y1), key_mode="green")
        raw_crops.append(crop)

    # Use median raw height so all 4 stride frames share one uniform body scale
    heights = sorted(im.size[1] for im in raw_crops)
    ref_h = float(heights[len(heights) // 2])
    base_scale = float(target_h) / ref_h
    print(f"[{char_id}_run] ref_h={ref_h:.0f}px -> scale={base_scale:.5f} (target {target_h}px)")

    frames = []
    for i, crop in enumerate(raw_crops):
        rows = scale_and_quantize(crop, base_scale, pal_rgb, max_w=64, max_h=48)
        ax = body_anchor_x(rows)
        frames.append({
            "name": f"run_{i}",
            "dur": 6,
            "w": len(rows[0]),
            "h": len(rows),
            "anchor_x": ax,
            "rows": rows,
        })
        print(f"  run_{i}: {len(rows[0]):2d}x{len(rows):2d} ax={ax}")

    out_path = os.path.join(ANIMS_DIR, f"{anim_name}.json")
    anim_obj = {
        "name": anim_name,
        "char": char_id,
        "loop": True,
        "palette16": pal_hex,
        "frames": frames,
    }
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(anim_obj, f, separators=(",", ":"))
    print(f"  -> Wrote {out_path}")
    return anim_obj


def render_contact(anims, out_path):
    scale = 3
    cw, ch = 56 * scale, 52 * scale
    canvas = Image.new("RGB", (4 * cw, len(anims) * ch), (20, 22, 34))
    for r, anim in enumerate(anims):
        pal = {k: hex_to_rgb(v) for k, v in anim["palette16"].items()}
        for c, fr in enumerate(anim["frames"]):
            ox, oy = c * cw, r * ch
            rows = fr["rows"]
            sh, sw = len(rows), len(rows[0])
            dx = ox + (cw - sw * scale) // 2
            dy = oy + ch - 12 - sh * scale
            for py, row in enumerate(rows):
                for px, ch_c in enumerate(row):
                    if ch_c == ".":
                        continue
                    rgb = pal.get(ch_c, (255, 0, 255))
                    for sy in range(scale):
                        for sx in range(scale):
                            canvas.putpixel((dx + px * scale + sx, dy + py * scale + sy), rgb)
    canvas.save(out_path)
    print(f"Wrote {out_path}")


def main():
    baked = [bake_run_sheet(*spec) for spec in FIGHTERS]
    render_contact(baked, "/tmp/run_cycles_contact.png")


if __name__ == "__main__":
    main()
