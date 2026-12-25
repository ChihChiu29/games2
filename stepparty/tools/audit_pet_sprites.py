#!/usr/bin/env python3
"""
Reusable sprite quality auditor for PawParty pet assets.
Checks every sprite in `stepparty/banners/` for:
  1. Solid body fill ratio >= 40% (catches white-fur bodies eaten by background removal)
  2. Interior transparent holes < 2%
  3. Semi-transparent haze < 10%
  4. Paired animation frames (_1.png and _2.png) with matching dimensions

Usage:
  python3 stepparty/tools/audit_pet_sprites.py
"""
from collections import deque
import glob
import os
import sys
from PIL import Image


def audit_sprite(path: str):
    im = Image.open(path).convert("RGBA")
    w, h = im.size
    bbox = im.getbbox()
    if not bbox:
        return {"w": w, "h": h, "fill_pct": 0.0, "hole_pct": 100.0, "semi_pct": 0.0}

    bw, bh = bbox[2] - bbox[0], bbox[3] - bbox[1]
    area = max(1, bw * bh)
    px = im.load()

    # Flood-fill exterior transparent pixels (alpha < 30) from border
    vis = [[False] * w for _ in range(h)]
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            if px[x, y][3] < 30 and not vis[y][x]:
                vis[y][x] = True
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            if px[x, y][3] < 30 and not vis[y][x]:
                vis[y][x] = True
                q.append((x, y))
    while q:
        cx, cy = q.popleft()
        for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
            if 0 <= nx < w and 0 <= ny < h and not vis[ny][nx] and px[nx, ny][3] < 30:
                vis[ny][nx] = True
                q.append((nx, ny))

    opaque = semi = holes = 0
    for y in range(h):
        for x in range(w):
            a = px[x, y][3]
            if not vis[y][x]:
                if a < 30:
                    holes += 1
                elif a < 230:
                    semi += 1
                else:
                    opaque += 1

    body = max(1, opaque + semi + holes)
    return {
        "w": w,
        "h": h,
        "fill_pct": opaque / area * 100.0,
        "hole_pct": holes / body * 100.0,
        "semi_pct": semi / body * 100.0,
    }


def main() -> int:
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    files = sorted(
        set(
            glob.glob(os.path.join(root, "banners", "*", "sprites", "*.png"))
            + glob.glob(os.path.join(root, "banners", "exclusive", "*.png"))
        )
    )
    issues = []
    sizes = {}
    for f in files:
        rel = os.path.relpath(f, root)
        m = audit_sprite(f)
        sizes[rel] = (m["w"], m["h"])
        if m["fill_pct"] < 40.0 or m["hole_pct"] > 2.0 or m["semi_pct"] > 10.0:
            issues.append(
                f"SOLIDITY: {rel} (fill={m['fill_pct']:.1f}%, holes={m['hole_pct']:.1f}%, semi={m['semi_pct']:.1f}%)"
            )
        if rel.endswith("_1.png"):
            mate = rel[:-6] + "_2.png"
            mate_abs = os.path.join(root, mate)
            if not os.path.exists(mate_abs):
                issues.append(f"MISSING_FRAME_2: {rel}")

    for rel, sz in sizes.items():
        if rel.endswith("_1.png"):
            mate = rel[:-6] + "_2.png"
            if mate in sizes and sizes[mate] != sz:
                issues.append(f"SIZE_MISMATCH: {rel} {sz} vs {mate} {sizes[mate]}")

    print(f"Audited {len(files)} banner/exclusive sprites -> {len(issues)} issue(s).")
    for item in issues:
        print("  -", item)
    return 1 if issues else 0


if __name__ == "__main__":
    raise SystemExit(main())
