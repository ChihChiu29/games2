#!/usr/bin/env python3
"""Slice 2x4 sticker sprite sheets into 256x256 transparent PNG drawables.

Uses border flood-fill so interior white fur (bunny, cat, panda, penguin)
remains 100% opaque while exterior white background becomes transparent.
"""

from __future__ import annotations

from collections import deque
from pathlib import Path
import shutil
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "assets_raw"
OUT_DIR = ROOT / "src" / "android" / "app" / "src" / "main" / "res" / "drawable-nodpi"

# Characters whose source sprite sheet faces left -> flip horizontally so ALL 24 runners face right
FLIP_HORIZONTAL_NAMES = {"chii_mochi", "chii_bluecat", "chii_usagi", "chii_momonga"}

SRC_SHEETS = [
    (
        Path("/home/chih/.gemini/antigravity-cli/brain/d6d2ad82-6ec0-4dd1-baa6-9a50e983fefe/stickers_set1_v2_1797655041166.jpg"),
        RAW_DIR / "stickers_set1.jpg",
        ["shiba", "cat", "bunny", "panda"],
    ),
    (
        Path("/home/chih/.gemini/antigravity-cli/brain/d6d2ad82-6ec0-4dd1-baa6-9a50e983fefe/stickers_set2_v3_1797655109679.jpg"),
        RAW_DIR / "stickers_set2.jpg",
        ["duck", "frog", "bear", "penguin"],
    ),
    (
        Path("/home/chih/.gemini/antigravity-cli/brain/27410fb3-9d19-4a5e-88fd-1bc4bf18da62/santa_set1_1797662910830.jpg"),
        RAW_DIR / "santa_set1.jpg",
        ["santa_shiba", "santa_bunny", "santa_cat", "santa_panda"],
    ),
    (
        Path("/home/chih/.gemini/antigravity-cli/brain/27410fb3-9d19-4a5e-88fd-1bc4bf18da62/santa_set2_v3_1797663079671.jpg"),
        RAW_DIR / "santa_set2.jpg",
        ["santa_duck", "santa_frog", "santa_bear", "santa_penguin"],
    ),
    (
        Path("/home/chih/.gemini/antigravity-cli/brain/27410fb3-9d19-4a5e-88fd-1bc4bf18da62/chiikawa_set1_1797670153869.jpg"),
        RAW_DIR / "chiikawa_set1.jpg",
        ["chii_mochi", "chii_bluecat", "chii_usagi", "chii_momonga"],
    ),
    (
        Path("/home/chih/.gemini/antigravity-cli/brain/27410fb3-9d19-4a5e-88fd-1bc4bf18da62/chiikawa_set2_1797670254271.jpg"),
        RAW_DIR / "chiikawa_set2.jpg",
        ["chii_otter", "chii_chestnut", "chii_shisa", "chii_pajama"],
    ),
    (
        Path("/home/chih/.gemini/antigravity-cli/brain/27410fb3-9d19-4a5e-88fd-1bc4bf18da62/corner_set1_1797715273722.jpg"),
        ROOT / "banners" / "2026-12-corner-pals" / "raw" / "corner_set1.jpg",
        ["corner_bear", "corner_penguin", "corner_cutlet", "corner_cat"],
    ),
    (
        Path("/home/chih/.gemini/antigravity-cli/brain/27410fb3-9d19-4a5e-88fd-1bc4bf18da62/corner_set2_1797715275048.jpg"),
        ROOT / "banners" / "2026-12-corner-pals" / "raw" / "corner_set2.jpg",
        ["corner_dino", "corner_shrimp", "corner_boba", "corner_snail"],
    ),
    (
        Path("/home/chih/.gemini/antigravity-cli/brain/27410fb3-9d19-4a5e-88fd-1bc4bf18da62/corner_set3_1797715276674.jpg"),
        ROOT / "banners" / "2026-12-corner-pals" / "raw" / "corner_set3.jpg",
        ["corner_ghost", "corner_sparrow", "corner_weed", "corner_owl"],
    ),
    (
        Path("/home/chih/.gemini/antigravity-cli/brain/27410fb3-9d19-4a5e-88fd-1bc4bf18da62/pusheen_set1_1797716096914.jpg"),
        ROOT / "banners" / "2026-12-pusheen-cats" / "raw" / "pusheen_set1.jpg",
        ["push_classic", "push_donut", "push_pizza", "push_boba"],
    ),
    (
        Path("/home/chih/.gemini/antigravity-cli/brain/27410fb3-9d19-4a5e-88fd-1bc4bf18da62/pusheen_set2_1797716144574.jpg"),
        ROOT / "banners" / "2026-12-pusheen-cats" / "raw" / "pusheen_set2.jpg",
        ["push_ramen", "push_gamer", "push_chef", "push_strawberry"],
    ),
    (
        Path("/home/chih/.gemini/antigravity-cli/brain/27410fb3-9d19-4a5e-88fd-1bc4bf18da62/pusheen_set3_1797716076237.jpg"),
        ROOT / "banners" / "2026-12-pusheen-cats" / "raw" / "pusheen_set3.jpg",
        ["push_mermaid", "push_dino", "push_unicorn", "push_dragon"],
    ),
]


def remove_white_bg_floodfill(img: Image.Image, threshold: int = 240) -> Image.Image:
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()

    visited = [[False] * w for _ in range(h)]
    q: deque[tuple[int, int]] = deque()

    def is_bg(r: int, g: int, b: int) -> bool:
        return r >= threshold and g >= threshold and b >= threshold

    for x in range(w):
        for y in (0, h - 1):
            r, g, b, _ = px[x, y]
            if is_bg(r, g, b) and not visited[y][x]:
                visited[y][x] = True
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            r, g, b, _ = px[x, y]
            if is_bg(r, g, b) and not visited[y][x]:
                visited[y][x] = True
                q.append((x, y))

    while q:
        cx, cy = q.popleft()
        px[cx, cy] = (255, 255, 255, 0)
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx]:
                r, g, b, _ = px[nx, ny]
                if is_bg(r, g, b):
                    visited[ny][nx] = True
                    q.append((nx, ny))

    # Soften 1-pixel anti-aliased fringe adjacent to transparent pixels
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            if r >= 220 and g >= 220 and b >= 220:
                has_trans_neighbor = (
                    px[x - 1, y][3] == 0
                    or px[x + 1, y][3] == 0
                    or px[x, y - 1][3] == 0
                    or px[x, y + 1][3] == 0
                )
                if has_trans_neighbor:
                    px[x, y] = (r, g, b, 90)

    return rgba


def trim_and_center(img: Image.Image, target_size: int = 256, pad: int = 14) -> Image.Image:
    bbox = img.getbbox()
    if bbox is None:
        return Image.new("RGBA", (target_size, target_size), (0, 0, 0, 0))
    cropped = img.crop(bbox)
    cw, ch = cropped.size
    max_dim = target_size - 2 * pad
    scale = min(max_dim / cw, max_dim / ch)
    nw = max(1, int(round(cw * scale)))
    nh = max(1, int(round(ch * scale)))
    resized = cropped.resize((nw, nh), Image.Resampling.LANCZOS)
    canvas = Image.new("RGBA", (target_size, target_size), (0, 0, 0, 0))
    ox = (target_size - nw) // 2
    oy = (target_size - nh) // 2
    canvas.paste(resized, (ox, oy), resized)
    return canvas


def find_splits(sheet: Image.Image, n_rows: int = 4, n_cols: int = 2, bg_thresh: int = 240) -> tuple[list[int], list[int]]:
    """Find optimal white-gap split lines for rows and columns so sprites are never clipped."""
    w, h = sheet.size
    px = sheet.load()

    # Count non-background pixels per row and per column
    row_ink = [0] * h
    col_ink = [0] * w
    for y in range(h):
        for x in range(w):
            r, g, b = px[x, y]
            if r < bg_thresh or g < bg_thresh or b < bg_thresh:
                row_ink[y] += 1
                col_ink[x] += 1

    def best_cuts(ink: list[int], total: int, parts: int) -> list[int]:
        cuts = [0]
        for i in range(1, parts):
            approx = int(round(total * i / parts))
            win = max(12, total // (parts * 3))
            lo = max(1, approx - win)
            hi = min(total - 1, approx + win)
            # Prefer the midpoint of the widest zero-ink band near approx; fallback to minimum ink
            min_val = min(ink[lo:hi])
            candidates = [idx for idx in range(lo, hi) if ink[idx] == min_val]
            # Pick candidate closest to approx, or midpoint of contiguous run containing closest
            best = min(candidates, key=lambda idx: abs(idx - approx))
            # Expand contiguous run of min_val around best and take its center
            left = best
            while left > lo and ink[left - 1] == min_val:
                left -= 1
            right = best
            while right < hi - 1 and ink[right + 1] == min_val:
                right += 1
            cuts.append((left + right) // 2)
        cuts.append(total)
        return cuts

    return best_cuts(row_ink, h, n_rows), best_cuts(col_ink, w, n_cols)


def main() -> None:
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    for src, raw_dst, names in SRC_SHEETS:
        raw_dst.parent.mkdir(parents=True, exist_ok=True)
        if src.exists() and not raw_dst.exists():
            shutil.copy2(src, raw_dst)
        sheet = Image.open(raw_dst).convert("RGB")
        if sheet.width > sheet.height:
            row_cuts, col_cuts = find_splits(sheet, n_rows=2, n_cols=4)
            print(f"{raw_dst.name} (2x4 landscape): row_cuts={row_cuts}, col_cuts={col_cuts}")
            for col_idx, name in enumerate(names):
                for row_idx in range(2):
                    x0, x1 = col_cuts[col_idx], col_cuts[col_idx + 1]
                    y0, y1 = row_cuts[row_idx], row_cuts[row_idx + 1]
                    cell = sheet.crop((x0, y0, x1, y1))
                    if name in FLIP_HORIZONTAL_NAMES:
                        cell = cell.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
                    trans = remove_white_bg_floodfill(cell)
                    out_img = trim_and_center(trans, target_size=256, pad=14)
                    out_path = OUT_DIR / f"ic_char_{name}_{row_idx + 1}.png"
                    out_img.save(out_path, format="PNG", optimize=True)
                    print(f"Saved {out_path.name} ({out_img.size})")
        else:
            row_cuts, col_cuts = find_splits(sheet, n_rows=4, n_cols=2)
            print(f"{raw_dst.name} (4x2 portrait): row_cuts={row_cuts}, col_cuts={col_cuts}")
            for row_idx, name in enumerate(names):
                for col_idx in range(2):
                    x0, x1 = col_cuts[col_idx], col_cuts[col_idx + 1]
                    y0, y1 = row_cuts[row_idx], row_cuts[row_idx + 1]
                    cell = sheet.crop((x0, y0, x1, y1))
                    if name in FLIP_HORIZONTAL_NAMES:
                        cell = cell.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
                    trans = remove_white_bg_floodfill(cell)
                    out_img = trim_and_center(trans, target_size=256, pad=14)
                    out_path = OUT_DIR / f"ic_char_{name}_{col_idx + 1}.png"
                    out_img.save(out_path, format="PNG", optimize=True)
                    print(f"Saved {out_path.name} ({out_img.size})")


if __name__ == "__main__":
    main()
