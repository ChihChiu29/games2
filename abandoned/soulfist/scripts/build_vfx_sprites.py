#!/usr/bin/env python3
"""
Generate crisp 16-color indexed arcade pixel-art VFX sprites (KOF / Samurai Shodown / CPS-2 style)
with proper dark outlines, multi-tone ramps, and jagged animated silhouettes.
Outputs soulfist/data/vfx_sprites.json and /tmp/vfx_contact.png for visual QA.
"""
import json
import math
import os
from PIL import Image

from import_sheet import hex_to_rgb
from build_kuro_anims import load_sheet_crops, scale_and_quantize

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_JSON = os.path.join(ROOT, "data", "vfx_sprites.json")

# Semantic 4-5 shade VFX palettes (compatible with GB4 collapse!)
PALETTES = {
    "VIOLET":  {"K": "#180628", "D": "#561088", "B": "#b030e8", "L": "#f088ff", "W": "#fff4ff"},
    "CRIMSON": {"K": "#24060c", "D": "#8c141c", "B": "#e82838", "L": "#ff9848", "W": "#fff6c8"},
    "GOLD":    {"K": "#261404", "D": "#9c4c10", "B": "#ff9820", "L": "#ffea70", "W": "#ffffff"},
    "CYAN":    {"K": "#081428", "D": "#1858b8", "B": "#38b8ff", "L": "#a8f0ff", "W": "#ffffff"},
    "ORANGE":  {"K": "#240c04", "D": "#a83410", "B": "#ff6818", "L": "#ffd048", "W": "#fffce0"},
    "DUST":    {"K": "#18141c", "D": "#585060", "B": "#988e9c", "L": "#d8d0c8", "W": "#fff8e8"},
    "PROPS16": {
        "K": "#12121a", "D": "#2c3442", "B": "#4e6074", "L": "#8aa0b8",
        "W": "#f8f8ff", "R": "#d82828", "r": "#7c1418", "O": "#ff781c",
        "Y": "#ffd840", "b": "#884a20", "d": "#4a2a16", "C": "#58d8ff",
        "P": "#9c38e8", "p": "#4c1478", "G": "#c8b088",
    },
}


def add_outline(grid, outline_ch="K"):
    h, w = len(grid), len(grid[0])
    out = [row[:] for row in grid]
    for y in range(h):
        for x in range(w):
            if grid[y][x] != ".":
                continue
            for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                nx, ny = x + dx, y + dy
                if 0 <= nx < w and 0 <= ny < h and grid[ny][nx] != ".":
                    out[y][x] = outline_ch
                    break
    return out


def to_rows(grid):
    return ["".join(r) for r in grid]


def make_ground_flame(phase=0):
    """36x24 jagged curling KOF-style ground flame tongues (2-frame animated)."""
    w, h = 36, 24
    g = [["."] * w for _ in range(h)]
    # 5 jagged flickering flame tongues of varying heights
    tongues = [
        (6,  12 if phase == 0 else 15, -0.35 if phase == 0 else 0.25, 3.4),
        (12, 18 if phase == 0 else 14,  0.28 if phase == 0 else -0.30, 4.2),
        (18, 21 if phase == 0 else 19, -0.22 if phase == 0 else 0.30, 4.8),
        (24, 15 if phase == 0 else 19,  0.32 if phase == 0 else -0.25, 4.0),
        (30, 11 if phase == 0 else 14, -0.30 if phase == 0 else 0.28, 3.2),
    ]
    # Scorched ember bed along bottom
    for y in range(h - 6, h - 1):
        for x in range(3, w - 3):
            dx = (x - w / 2.0) / (w * 0.44)
            dy = (y - (h - 3.5)) / 2.8
            if dx * dx + dy * dy <= 1.0:
                g[y][x] = "D" if (x + y + phase) % 3 == 0 else "B"

    # Flame tongues curving upward with sharp tips
    for cx, fh, sway, rad in tongues:
        for i in range(fh):
            t = i / float(max(1, fh - 1))  # 0 at base -> 1 at tip
            y = h - 3 - i
            if y < 1:
                continue
            curve = math.sin(t * math.pi * 1.4 + phase * 1.7) * (2.6 * sway) + sway * t * 3.2
            half_w = rad * ((1.0 - t) ** 0.72)
            for x in range(1, w - 1):
                d = abs(x - (cx + curve))
                if d <= half_w:
                    if t < 0.38 and d <= half_w * 0.48:
                        g[y][x] = "W"
                    elif t < 0.68 and d <= half_w * 0.72:
                        g[y][x] = "L"
                    elif t < 0.88:
                        g[y][x] = "B"
                    else:
                        g[y][x] = "D"
    # Detached floating embers
    embers = [(9, 4), (21, 2), (28, 6)] if phase == 0 else [(7, 6), (16, 3), (26, 4)]
    for ex, ey in embers:
        g[ey][ex] = "W"
        if ey + 1 < h:
            g[ey + 1][ex] = "L"
    return to_rows(add_outline(g))


def make_iai_slash_wave():
    """64x24 razor-sharp Samurai Shodown horizontal crescent slash wave facing right."""
    w, h = 64, 24
    g = [["."] * w for _ in range(h)]
    cy = h / 2.0
    for y in range(1, h - 1):
        ny = (y - cy) / (h * 0.46)  # -1..1
        # Sharp curved leading edge on the right, swept trailing streaks on the left
        lead_x = w - 3 - (ny * ny) * 20.0
        thick = 28.0 * (1.0 - ny * ny * 0.78)
        # Jagged trailing wisps
        wisp = (math.sin(y * 1.9) * 5.0 + math.cos(y * 3.3) * 3.5)
        tail_x = max(2.0, lead_x - thick - wisp)
        for x in range(1, w - 1):
            if tail_x <= x <= lead_x:
                dist_lead = lead_x - x
                if dist_lead < 4.0 and abs(ny) < 0.85:
                    g[y][x] = "W"
                elif dist_lead < 10.5:
                    g[y][x] = "L"
                elif dist_lead < 19.0:
                    g[y][x] = "B"
                elif (x + y) % 2 == 0:
                    g[y][x] = "D"
    return to_rows(add_outline(g))


def make_swallow_arc():
    """44x44 dramatic curving fiery crescent slash arc facing right."""
    w, h = 44, 44
    g = [["."] * w for _ in range(h)]
    cx, cy = 12.0, 22.0
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            dx, dy = x - cx, y - cy
            r = math.hypot(dx, dy)
            ang = math.atan2(dy, dx)
            if -1.45 <= ang <= 1.35:
                taper = math.cos(ang * 0.95)
                outer_r = 28.0 + math.sin(ang * 6.0) * 1.2
                inner_r = outer_r - (12.0 * taper)
                if inner_r <= r <= outer_r:
                    d_out = outer_r - r
                    if d_out < 3.0 and taper > 0.35:
                        g[y][x] = "W"
                    elif d_out < 6.0:
                        g[y][x] = "L"
                    elif d_out < 9.5:
                        g[y][x] = "B"
                    else:
                        g[y][x] = "D"
    return to_rows(add_outline(g))


def make_oni_pillar(phase=0):
    """38x52 swirling rising Oni flame vortex column (2-frame)."""
    w, h = 38, 52
    g = [["."] * w for _ in range(h)]
    for y in range(2, h - 2):
        t = (h - 2 - y) / float(h - 4)  # 0 bottom -> 1 top
        swirl = math.sin(t * 7.5 + phase * 2.4) * (5.5 * (0.4 + t * 0.6))
        rad = (12.5 * (1.0 - t * 0.45)) + math.sin(t * 14.0 + phase * 3.0) * 2.2
        cx = w / 2.0 + swirl
        for x in range(1, w - 1):
            d = abs(x - cx)
            if d <= rad:
                # Diagonal fiery spiral bands
                band = math.sin((x - cx) * 0.45 + y * 0.35 + phase * 2.2)
                if d <= rad * 0.36 and t < 0.85:
                    g[y][x] = "W"
                elif d <= rad * 0.65 or band > 0.45:
                    g[y][x] = "L"
                elif d <= rad * 0.88:
                    g[y][x] = "B"
                else:
                    g[y][x] = "D"
    return to_rows(add_outline(g))


def make_hadou_head(phase=0):
    """44x32 crackling Capcom Shinku Hadou plasma wave head facing right."""
    w, h = 44, 32
    g = [["."] * w for _ in range(h)]
    cx, cy = 28.0, 16.0
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            # Rounded blazing plasma head on right + jagged streaming tail on left
            dx = (x - cx) / 13.5
            dy = (y - cy) / 12.5
            in_head = (x >= 16 and dx * dx + dy * dy <= 1.0)
            tail_half = 9.5 * (x / 24.0) + math.sin(y * 1.4 + phase * 2.0) * 2.4
            in_tail = (x < 26 and abs(y - cy) <= tail_half and x >= 2)
            if in_head or in_tail:
                r = math.hypot((x - cx) / 1.1, y - cy)
                if r < 6.0 or (in_tail and abs(y - cy) < 3.2 and x > 8):
                    g[y][x] = "W"
                elif r < 9.5 or (in_tail and abs(y - cy) < 6.0):
                    g[y][x] = "L"
                elif r < 12.5 or (in_tail and (x + y + phase) % 2 == 0):
                    g[y][x] = "B"
                else:
                    g[y][x] = "D"
    return to_rows(add_outline(g))


def make_hit_spark():
    """24x24 sharp spiky KOF/CPS-2 impact starburst."""
    w, h = 24, 24
    g = [["."] * w for _ in range(h)]
    cx, cy = 12.0, 12.0
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            dx, dy = x - cx, y - cy
            r = math.hypot(dx, dy)
            ang = math.atan2(dy, dx)
            spike = 4.5 + 6.5 * (abs(math.cos(ang * 4.0)) ** 2.4)
            if r <= spike:
                if r <= 3.5:
                    g[y][x] = "W"
                elif r <= 6.5:
                    g[y][x] = "L"
                else:
                    g[y][x] = "B"
    return to_rows(add_outline(g))


def render_contact(sprites, out_path):
    scale = 3
    cw, ch = 70 * scale, 58 * scale
    cols = 4
    rows_n = (len(sprites) + cols - 1) // cols
    canvas = Image.new("RGB", (cols * cw, rows_n * ch), (20, 20, 30))
    for idx, (name, data) in enumerate(sprites.items()):
        r, c = divmod(idx, cols)
        ox, oy = c * cw, r * ch
        pal = PALETTES[data["default_pal"]]
        rows = data["rows"]
        sh, sw = len(rows), len(rows[0])
        dx = ox + (cw - sw * scale) // 2
        dy = oy + (ch - sh * scale) // 2
        for py, row in enumerate(rows):
            for px, ch_c in enumerate(row):
                if ch_c == ".":
                    continue
                hx = pal[ch_c].lstrip("#")
                rgb = (int(hx[0:2], 16), int(hx[2:4], 16), int(hx[4:6], 16))
                for sy in range(scale):
                    for sx in range(scale):
                        canvas.putpixel((dx + px * scale + sx, dy + py * scale + sy), rgb)
    canvas.save(out_path)


def main():
    sprites = {
        "ground_flame_0": {"default_pal": "VIOLET", "rows": make_ground_flame(0)},
        "ground_flame_1": {"default_pal": "VIOLET", "rows": make_ground_flame(1)},
        "iai_wave":       {"default_pal": "CYAN",   "rows": make_iai_slash_wave()},
        "swallow_arc":    {"default_pal": "ORANGE", "rows": make_swallow_arc()},
        "oni_pillar_0":   {"default_pal": "VIOLET", "rows": make_oni_pillar(0)},
        "oni_pillar_1":   {"default_pal": "VIOLET", "rows": make_oni_pillar(1)},
        "hadou_head_0":   {"default_pal": "CYAN",   "rows": make_hadou_head(0)},
        "hit_spark":      {"default_pal": "GOLD",   "rows": make_hit_spark()},
    }

    # Bake real 16-color pixel-art enemy projectiles & props from en_props_projectiles_sheet.jpg
    props_sheet = os.path.join(ROOT, "assets_src", "en_props_projectiles_sheet.jpg")
    if os.path.exists(props_sheet):
        crops = load_sheet_crops("en_props_projectiles_sheet.jpg")
        pal_rgb = {k: hex_to_rgb(v) for k, v in PALETTES["PROPS16"].items()}
        prop_specs = [
            ("en_dumpster_0",  0, 0, 26),
            ("en_dumpster_1",  0, 1, 26),
            ("en_soda_can",    0, 2, 12),
            ("en_kunai",       0, 3, 10),
            ("en_thunder_orb", 1, 0, 22),
            ("en_tremor_wave", 1, 1, 20),
            ("en_ramen_bowl",  1, 2, 16),
            ("en_oil_flame",   1, 3, 18),
        ]
        for sname, r, c, th in prop_specs:
            im = crops[(r, c)]
            sc = float(th) / float(max(1, im.size[1]))
            rows = scale_and_quantize(im, sc, pal_rgb, max_w=40, max_h=34)
            # Trim empty top/bottom rows so projectiles center tightly on their hitbox
            while len(rows) > 1 and all(ch == "." for ch in rows[0]):
                rows.pop(0)
            while len(rows) > 1 and all(ch == "." for ch in rows[-1]):
                rows.pop()
            sprites[sname] = {"default_pal": "PROPS16", "rows": rows}
            print(f"  [PROP] {sname:16s}: {len(rows[0]):2d}x{len(rows):2d}")

    out = {"palettes": PALETTES, "sprites": sprites}
    with open(OUT_JSON, "w", encoding="utf-8") as f:
        json.dump(out, f, separators=(",", ":"))
    print(f"Wrote {OUT_JSON} ({os.path.getsize(OUT_JSON) // 1024} KB)")
    render_contact(sprites, "/tmp/vfx_contact.png")
    print("Wrote /tmp/vfx_contact.png")


if __name__ == "__main__":
    main()
