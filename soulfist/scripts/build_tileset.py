#!/usr/bin/env python3
"""
Bake 16-color semantic indexed tileset & prop kit from soulfist/assets_src/tiles_slums_sheet.jpg
into soulfist/data/tiles_slums.json, with 3 theme palettes (SLUMS, SHRINE, FOUNDRY)
that remap the exact same 16 semantic indices cleanly.
Also writes /tmp/tiles_slums_contact.png for mandatory visual QA.
"""
import json
import os
from PIL import Image

from import_sheet import hex_to_rgb


def is_bg_pixel(r, g, b):
    """Detect solid #FF00FF magenta background and JPEG edge fringes."""
    return (r > 180 and b > 180 and g < 90) or (r > 155 and b > 155 and g < 75 and (r + b) > g * 3 + 120)

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC_IMG = os.path.join(ROOT, "assets_src", "tiles_slums_sheet.jpg")
OUT_JSON = os.path.join(ROOT, "data", "tiles_slums.json")

# 15 non-transparent semantic color slots (+ '.' transparent)
# Shared across all 12 tiles & props so 1 tileset renders in SLUMS / SHRINE / FOUNDRY!
PALETTES = {
    "SLUMS": {
        "K": "#10121c",  # deep outline / shadow
        "D": "#242838",  # dark slate / brick shadow
        "B": "#3e465a",  # mid slate / asphalt / concrete
        "L": "#6c768c",  # light concrete / steel highlight
        "W": "#c4d0e0",  # specular metal / bright highlight
        "d": "#3c2824",  # dark wood / rust / brick warm shadow
        "m": "#6e4630",  # mid wood / warm brick / copper
        "l": "#a87448",  # light wood / tan crate highlight
        "R": "#c82c34",  # crimson drum / red warning light
        "r": "#7c1824",  # dark crimson shade
        "Y": "#f2b828",  # hazard yellow / warm lantern core
        "y": "#fff288",  # bright lantern / window / hazard highlight
        "C": "#48d8f0",  # cyan neon tube / puddle reflection
        "P": "#f068a8",  # pink/magenta neon storefront sign
        "S": "#1a2030",  # twilight sky / dark building silhouette
    },
    "SHRINE": {
        "K": "#140a10",
        "D": "#2c1820",
        "B": "#4a2c34",
        "L": "#7c545c",
        "W": "#e0c8cc",
        "d": "#381c14",
        "m": "#743420",
        "l": "#b8643c",
        "R": "#e02828",
        "r": "#881018",
        "Y": "#ffaa28",
        "y": "#fff080",
        "C": "#ff7840",
        "P": "#ff4858",
        "S": "#221018",
    },
    "FOUNDRY": {
        "K": "#120c08",
        "D": "#2c2018",
        "B": "#4c3a2c",
        "L": "#7c6652",
        "W": "#d4c4ae",
        "d": "#442210",
        "m": "#80401c",
        "l": "#bc6e30",
        "R": "#e83818",
        "r": "#901c0c",
        "Y": "#ff9818",
        "y": "#ffea68",
        "C": "#ff6020",
        "P": "#ffbe38",
        "S": "#20140c",
    },
}

# (key, row, col, target_w, target_h, preserve_aspect)
TILE_SPECS = [
    ("wall_brick",    0, 0, 32, 32, False),
    ("wall_shutter",  0, 1, 32, 32, False),
    ("road_asphalt",  0, 2, 32, 32, False),
    ("elev_deck",     0, 3, 32, 32, False),
    ("stairs_up",     1, 0, 40, 40, True),
    ("stairs_down",   1, 1, 40, 40, True),
    ("bridge_girder", 1, 2, 36, 28, True),
    ("skyline",       1, 3, 48, 48, False),
    ("prop_crate",    2, 0, 24, 24, True),
    ("prop_barrel",   2, 1, 20, 26, True),
    ("prop_lantern",  2, 2, 22, 30, True),
    ("hazard_crane",  2, 3, 24, 34, True),
]


def crop_cell_tight(img, row, col, cols=4, rows=3):
    W, H = img.size
    cw, ch = W // cols, H // rows
    x0, y0 = col * cw, row * ch
    cell = img.crop((x0, y0, x0 + cw, y0 + ch)).convert("RGB")
    px = cell.load()
    min_x, min_y, max_x, max_y = cw, ch, -1, -1
    for y in range(ch):
        for x in range(cw):
            r, g, b = px[x, y]
            if not is_bg_pixel(r, g, b):
                if x < min_x: min_x = x
                if y < min_y: min_y = y
                if x > max_x: max_x = x
                if y > max_y: max_y = y
    if max_x < min_x:
        return cell
    return cell.crop((min_x, min_y, max_x + 1, max_y + 1))


def quantize_tile(crop, tw, th, preserve_aspect, pal_rgb, allow_pink=False):
    if preserve_aspect:
        cw, ch = crop.size
        scale = min(tw / float(cw), th / float(ch))
        nw = max(4, int(round(cw * scale)))
        nh = max(4, int(round(ch * scale)))
    else:
        nw, nh = tw, th

    small = crop.resize((nw, nh), Image.Resampling.NEAREST)
    px = small.load()
    active_pal = pal_rgb if allow_pink else {k: v for k, v in pal_rgb.items() if k != "P"}
    rows = []
    for y in range(nh):
        line = []
        for x in range(nw):
            r, g, b = px[x, y]
            # Strict magenta key check (handle JPEG fringe around #FF00FF)
            if is_bg_pixel(r, g, b) or (not allow_pink and r > 135 and b > 135 and g < 100 and (r + b) > g * 2 + 100):
                line.append(".")
                continue
            best_k, best_d = "K", 10**9
            for k, (pr, pg, pb) in active_pal.items():
                dr, dg, db = r - pr, g - pg, b - pb
                d = dr * dr * 2 + dg * dg * 4 + db * db * 3
                if d < best_d:
                    best_d = d
                    best_k = k
            line.append(best_k)
        rows.append("".join(line))
    return rows


def render_contact(tiles, pal):
    pal_rgb = {k: hex_to_rgb(v) for k, v in pal.items()}
    cols, rows_n = 4, 3
    cell_w, cell_h = 64, 64
    scale = 3
    out = Image.new("RGB", (cols * cell_w * scale, rows_n * cell_h * scale), (22, 24, 36))
    for idx, (key, r, c, *_rest) in enumerate(TILE_SPECS):
        t = tiles[key]
        tw, th = len(t[0]), len(t)
        img = Image.new("RGBA", (tw, th), (0, 0, 0, 0))
        ipx = img.load()
        for y, row in enumerate(t):
            for x, ch in enumerate(row):
                if ch != ".":
                    ipx[x, y] = pal_rgb[ch] + (255,)
        big = img.resize((tw * scale, th * scale), Image.Resampling.NEAREST)
        ox = c * cell_w * scale + (cell_w * scale - tw * scale) // 2
        oy = r * cell_h * scale + (cell_h * scale - th * scale) // 2
        out.paste(big, (ox, oy), big)
    out.save("/tmp/tiles_slums_contact.png")


def main():
    img = Image.open(SRC_IMG).convert("RGB")
    pal_rgb = {k: hex_to_rgb(v) for k, v in PALETTES["SLUMS"].items()}
    tiles = {}
    for key, r, c, tw, th, keep in TILE_SPECS:
        crop = crop_cell_tight(img, r, c)
        rows = quantize_tile(crop, tw, th, keep, pal_rgb, allow_pink=(key == "wall_shutter"))
        tiles[key] = rows
        print(f"  {key:14s}: {len(rows[0]):2d}x{len(rows):2d} (from {crop.size[0]}x{crop.size[1]})")

    data = {
        "name": "AREA_1_SLUMS",
        "palettes": PALETTES,
        "tiles": tiles,
    }
    with open(OUT_JSON, "w") as f:
        json.dump(data, f, indent=2)
    render_contact(tiles, PALETTES["SLUMS"])
    print(f"Wrote {OUT_JSON} and /tmp/tiles_slums_contact.png")


if __name__ == "__main__":
    main()
