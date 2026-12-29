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
]


def render_contact_sheet(baked, out_path):
    scale = 2
    cell_w, cell_h = 104 * scale, 74 * scale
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
        mw, mh = (104, 70) if is_large else (76, 48)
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
