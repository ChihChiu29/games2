#!/usr/bin/env python3
"""
Bake 16-color indexed enemy, elite, and boss sprite sheets into
soulfist/data/enemies_sprites.json and render /tmp/enemies_contact.png for visual QA.

Uses the same valley-aware splitting, uniform body-height scaling, and
body-only anchor_x calculation as the playable fighters.
"""
import json
import os
from PIL import Image

from import_sheet import hex_to_rgb
from build_kuro_anims import (
    ROOT,
    SRC_DIR,
    load_sheet_crops,
    scale_and_quantize,
    body_anchor_x,
)

OUT_JSON = os.path.join(ROOT, "data", "enemies_sprites.json")

ENEMY_SPECS = [
    {
        "id": "ENEMY_SHINOBI",
        "name": "BLINK SHINOBI",
        "sheet": "enemy_shinobi_sheet.jpg",
        "target_h": 37,
        "poses": [
            ("idle", 0, 0),
            ("walk", 0, 1),
            ("throw", 0, 2),
            ("flip", 0, 3),
            ("dive", 1, 0),
            ("slash", 1, 1),
            ("hurt", 1, 2),
            ("down", 1, 3),
        ],
        "palette16": {
            "K": "#101018",
            "D": "#222430",
            "B": "#383C4C",
            "L": "#5A6074",
            "S": "#E8AC84",
            "s": "#B87854",
            "H": "#1A1A26",
            "W": "#F0F4F8",
            "M": "#9AA6B8",
            "P": "#5E6678",
            "R": "#D82834",
            "r": "#8C1420",
            "O": "#FF7030",
            "G": "#FF3838",
            "Y": "#FFF080",
        },
    },
    {
        "id": "ENEMY_BULWARK",
        "name": "IRON BULWARK",
        "sheet": "enemy_bulwark_sheet.jpg",
        "target_h": 42,
        "poses": [
            ("idle", 0, 0),
            ("walk", 0, 1),
            ("block", 0, 2),
            ("charge", 0, 3),
            ("windup", 1, 0),
            ("slam", 1, 1),
            ("hurt", 1, 2),
            ("down", 1, 3),
        ],
        "palette16": {
            "K": "#101218",
            "D": "#282E38",
            "B": "#465060",
            "L": "#6E7C90",
            "S": "#E4A87E",
            "s": "#AC724E",
            "H": "#1C2028",
            "W": "#F4F8FF",
            "M": "#9AA8BC",
            "P": "#586476",
            "R": "#D88820",
            "r": "#8A4C10",
            "O": "#FFAE28",
            "G": "#5CE8D0",
            "Y": "#FFF278",
        },
    },
    {
        "id": "ELITE_ONI",
        "name": "ONI JUGGERNAUT",
        "sheet": "elite_oni_sheet.jpg",
        "target_h": 54,
        "poses": [
            ("idle", 0, 0),
            ("walk", 0, 1),
            ("crouch", 0, 2),
            ("charge", 0, 3),
            ("windup", 1, 0),
            ("slam", 1, 1),
            ("roar", 1, 2),
            ("down", 1, 3),
        ],
        "palette16": {
            "K": "#140A0C",
            "D": "#4A1014",
            "B": "#9E1C1E",
            "L": "#D83428",
            "S": "#F0583C",
            "s": "#721418",
            "H": "#1E202C",
            "W": "#F6F0DC",
            "M": "#8C929E",
            "P": "#464A54",
            "R": "#B88E4A",
            "r": "#684A24",
            "O": "#FF7A18",
            "G": "#FF3C14",
            "Y": "#FFF078",
        },
    },
    {
        "id": "BOSS_KUROGANE",
        "name": "SHOGUN KUROGANE",
        "sheet": "boss_kurogane_sheet.jpg",
        "target_h": 56,
        "poses": [
            ("idle", 0, 0),
            ("walk", 0, 1),
            ("windup", 0, 2),
            ("slash", 0, 3),
            ("roar", 1, 0),
            ("thrust", 1, 1),
            ("hurt", 1, 2),
            ("down", 1, 3),
        ],
        "palette16": {
            "K": "#0E0C16",
            "D": "#1E1C2E",
            "B": "#36344E",
            "L": "#5C587A",
            "S": "#D4A038",
            "s": "#8C621C",
            "H": "#181422",
            "W": "#F8F4F8",
            "M": "#B8C4D8",
            "P": "#687288",
            "R": "#C81E2C",
            "r": "#74101A",
            "O": "#FF5E20",
            "G": "#FF2440",
            "Y": "#FFF080",
        },
    },
    {
        "id": "BOSS_KAZUCHI",
        "name": "KAZUCHI THUNDER-DRUMMER",
        "sheet": "boss_kazuchi_sheet.jpg",
        "target_h": 58,
        "max_w": 116,
        "max_h": 72,
        "poses": [
            ("idle", 0, 0),
            ("walk", 0, 1),
            ("windup", 0, 2),
            ("slam", 0, 3),
            ("roar", 1, 0),
            ("glaive", 1, 1),
            ("hurt", 1, 2),
            ("down", 1, 3),
        ],
        "palette16": {
            "K": "#0C0E18",
            "D": "#1C2030",
            "B": "#32384C",
            "L": "#566078",
            "S": "#E8AA82",
            "s": "#B0724E",
            "H": "#E4EEF8",
            "W": "#F8FCFF",
            "M": "#90A8C0",
            "P": "#3494C8",
            "R": "#24D4F8",
            "r": "#10688C",
            "O": "#D89A2C",
            "G": "#8CF6FF",
            "Y": "#FFF27A",
        },
    },
    {
        "id": "EN_VEND_MIMIC",
        "name": "VENDING MIMIC",
        "sheet": "en_vend_mimic_sheet.jpg",
        "target_h": 40,
        "max_w": 84,
        "max_h": 52,
        "poses": [
            ("idle", 0, 0),
            ("walk", 0, 1),
            ("windup", 0, 2),
            ("shoot", 0, 3),
            ("crouch", 1, 0),
            ("chomp", 1, 1),
            ("hurt", 1, 2),
            ("down", 1, 3),
        ],
        "palette16": {
            "K": "#0E1018",
            "D": "#1C3E62",
            "B": "#2C78B4",
            "L": "#5CB8E8",
            "S": "#9CE0F8",
            "s": "#4A5668",
            "H": "#2C3240",
            "W": "#F6F4EC",
            "M": "#98A4B4",
            "P": "#542028",
            "R": "#D82834",
            "r": "#8A1620",
            "O": "#F88024",
            "G": "#F8C838",
            "Y": "#FFF690",
        },
    },
    {
        "id": "EN_NEON_BRUISER",
        "name": "NEON SIGN-SWINGER",
        "sheet": "en_neon_bruiser_sheet.jpg",
        "target_h": 42,
        "max_w": 96,
        "max_h": 56,
        "poses": [
            ("idle", 0, 0),
            ("walk", 0, 1),
            ("windup", 0, 2),
            ("swing", 0, 3),
            ("lift", 1, 0),
            ("slam", 1, 1),
            ("hurt", 1, 2),
            ("down", 1, 3),
        ],
        "palette16": {
            "K": "#0E0C16",
            "D": "#221E2E",
            "B": "#3E384E",
            "L": "#6E5888",
            "S": "#EAA880",
            "s": "#B4704C",
            "H": "#582478",
            "W": "#F8F4F8",
            "M": "#9CA6B8",
            "P": "#586274",
            "R": "#F03898",
            "r": "#9C1C64",
            "O": "#FF90D0",
            "G": "#44E8FF",
            "Y": "#FFF27C",
        },
    },
    {
        "id": "EN_DUMPSTER_HULK",
        "name": "DUMPSTER HULK",
        "sheet": "en_dumpster_hulk_sheet.jpg",
        "target_h": 44,
        "max_w": 92,
        "max_h": 62,
        "poses": [
            ("idle", 0, 0),
            ("walk", 0, 1),
            ("lift", 0, 2),
            ("toss", 0, 3),
            ("windup", 1, 0),
            ("ram", 1, 1),
            ("hurt", 1, 2),
            ("down", 1, 3),
        ],
        "palette16": {
            "K": "#101016",
            "D": "#2A2E38",
            "B": "#485466",
            "L": "#78889E",
            "S": "#E8A67C",
            "s": "#AE6E48",
            "H": "#42281C",
            "W": "#F6F4EC",
            "M": "#98A4B4",
            "P": "#6C4628",
            "R": "#E8641C",
            "r": "#983810",
            "O": "#F8A428",
            "G": "#F8CC2C",
            "Y": "#FFF490",
        },
    },
    {
        "id": "EN_RAMEN_PYRO",
        "name": "RAMEN-CART PYRO",
        "sheet": "en_ramen_pyro_sheet.jpg",
        "target_h": 40,
        "max_w": 96,
        "max_h": 54,
        "poses": [
            ("idle", 0, 0),
            ("walk", 0, 1),
            ("windup", 0, 2),
            ("flame", 0, 3),
            ("ladle_up", 1, 0),
            ("ladle", 1, 1),
            ("hurt", 1, 2),
            ("down", 1, 3),
        ],
        "palette16": {
            "K": "#120E14",
            "D": "#2C2428",
            "B": "#5E3C26",
            "L": "#966640",
            "S": "#EAA880",
            "s": "#B4704C",
            "H": "#38241C",
            "W": "#F4F0E6",
            "M": "#A4A4AE",
            "P": "#5A5C68",
            "R": "#C4282C",
            "r": "#7C161C",
            "O": "#F8781C",
            "G": "#F8B82C",
            "Y": "#FFF694",
        },
    },
    {
        "id": "ELITE_IRON_GIRDER",
        "name": "TETSUO — IRON GIRDER",
        "sheet": "elite_iron_girder_sheet.jpg",
        "target_h": 52,
        "max_w": 112,
        "max_h": 72,
        "poses": [
            ("idle", 0, 0),
            ("walk1", 0, 1),
            ("walk2", 0, 2),
            ("windup", 0, 3),
            ("slam", 1, 0),
            ("charge", 1, 1),
            ("hurt", 1, 2),
            ("down", 1, 3),
        ],
        "palette16": {
            "K": "#12121A",
            "D": "#262C38",
            "B": "#465266",
            "L": "#78889E",
            "S": "#E8A67C",
            "s": "#B06E48",
            "H": "#643C24",
            "W": "#F4F2EA",
            "M": "#9EAAB8",
            "P": "#543826",
            "R": "#D0282C",
            "r": "#84181C",
            "O": "#F07C20",
            "G": "#F2C42E",
            "Y": "#FFF290",
        },
    },
]


def render_contact_sheet(baked, out_path):
    scale = 2
    cell_w, cell_h = 118 * scale, 74 * scale
    cols = 4
    rows_n = len(baked) * 2
    canvas = Image.new("RGB", (cols * cell_w, rows_n * cell_h), (22, 22, 32))
    for e_idx, entry in enumerate(baked):
        pal_rgb = {k: hex_to_rgb(v) for k, v in entry["palette16"].items()}
        for p_idx, (pname, pdata) in enumerate(entry["poses"].items()):
            r = e_idx * 2 + (p_idx // 4)
            c = p_idx % 4
            ox, oy = c * cell_w, r * cell_h
            rows = pdata["rows"]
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
                            tx = dx + px * scale + sx
                            ty = dy + py * scale + sy
                            if 0 <= tx < canvas.width and 0 <= ty < canvas.height:
                                canvas.putpixel((tx, ty), rgb)
    canvas.save(out_path)


def strip_tiny_islands(rows, min_pixels=40):
    """Remove stray disconnected neighbor-cell flecks smaller than min_pixels."""
    h, w = len(rows), len(rows[0])
    grid = [list(r) for r in rows]
    vis = [[False] * w for _ in range(h)]
    comps = []
    for y in range(h):
        for x in range(w):
            if grid[y][x] != "." and not vis[y][x]:
                q = [(x, y)]
                vis[y][x] = True
                pts = []
                while q:
                    cx, cy = q.pop()
                    pts.append((cx, cy))
                    for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                        nx, ny = cx + dx, cy + dy
                        if 0 <= nx < w and 0 <= ny < h and not vis[ny][nx] and grid[ny][nx] != ".":
                            vis[ny][nx] = True
                            q.append((nx, ny))
                comps.append(pts)
    if len(comps) <= 1:
        return rows
    biggest = max(len(c) for c in comps)
    for c in comps:
        if len(c) < min_pixels and len(c) < biggest // 4:
            for cx, cy in c:
                grid[cy][cx] = "."
    return ["".join(r) for r in grid]


def main():
    baked = []
    for spec in ENEMY_SPECS:
        sheet_path = os.path.join(SRC_DIR, spec["sheet"])
        if not os.path.exists(sheet_path):
            print(f"[SKIP] {spec['id']} ({spec['sheet']} not found)")
            continue
        pal_rgb = {k: hex_to_rgb(v) for k, v in spec["palette16"].items()}
        crops = load_sheet_crops(spec["sheet"])
        idle_h = crops[(0, 0)].size[1]
        base_scale = float(spec["target_h"]) / float(idle_h)
        print(f"[{spec['id']}] idle_h={idle_h}px -> scale={base_scale:.5f} (target {spec['target_h']}px)")
        poses_out = {}
        is_large = spec["target_h"] >= 50
        mw = spec.get("max_w", 104 if is_large else 76)
        mh = spec.get("max_h", 70 if is_large else 48)
        for pname, r, c in spec["poses"]:
            rows = scale_and_quantize(crops[(r, c)], base_scale, pal_rgb, max_w=mw, max_h=mh)
            if (spec["id"], pname) in (("ELITE_ONI", "roar"), ("BOSS_KUROGANE", "hurt")):
                rows = strip_tiny_islands(rows, min_pixels=45)
            ax = body_anchor_x(rows)
            poses_out[pname] = {
                "w": len(rows[0]),
                "h": len(rows),
                "anchor_x": ax,
                "rows": rows,
            }
            print(f"  {pname:8s}: {len(rows[0]):2d}x{len(rows):2d} ax={ax}")
        baked.append({
            "id": spec["id"],
            "name": spec["name"],
            "palette16": spec["palette16"],
            "poses": poses_out,
        })

    os.makedirs(os.path.dirname(OUT_JSON), exist_ok=True)
    out_obj = {"enemies": {e["id"]: e for e in baked}}
    with open(OUT_JSON, "w", encoding="utf-8") as f:
        json.dump(out_obj, f, separators=(",", ":"))
    print(f"Wrote {OUT_JSON} ({os.path.getsize(OUT_JSON) // 1024} KB)")
    render_contact_sheet(baked, "/tmp/enemies_contact.png")
    print("Wrote /tmp/enemies_contact.png")


if __name__ == "__main__":
    main()
