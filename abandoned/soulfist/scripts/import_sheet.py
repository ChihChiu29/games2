#!/usr/bin/env python3
"""
Extract 16-bit pixel-art sprite sheets (e.g., 4x2 Nano Banana sheets on #00FF00
or #FF00FF chroma-key backgrounds) and quantize each cell cleanly to a
character's 16-color semantic indexed palette (.KDBLSsHWMPRrOGY).

Usage:
  python3 soulfist/scripts/import_sheet.py <sheet.png> --char CHAR_KURO \
      --cols 4 --rows 2 --key green --target-h 40 --preview /tmp/preview.png
"""
import argparse
import json
import os
from collections import deque
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CHARS_JSON = os.path.join(ROOT, "data", "characters_index.json")

PALETTE_CHARS = ["K", "D", "B", "L", "S", "s", "H", "W", "M", "P", "R", "r", "O", "G", "Y"]


def hex_to_rgb(h):
    h = h.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


def load_char_palette(char_id):
    with open(CHARS_JSON, "r", encoding="utf-8") as f:
        data = json.load(f)
    for ch in data["characters"]:
        if ch["id"] == char_id:
            pal = {}
            for sym in PALETTE_CHARS:
                if sym in ch["palette16"]:
                    pal[sym] = hex_to_rgb(ch["palette16"][sym])
            return pal
    raise ValueError(f"Character {char_id} not found in {CHARS_JSON}")


def is_key_color(r, g, b, key_mode):
    if key_mode == "green":
        # Pure/near neon green (#00FF00) with tolerance for JPEG/compression noise
        return g > 140 and (g - max(r, b)) > 55
    else:
        # Magenta (#FF00FF)
        return r > 140 and b > 140 and (min(r, b) - g) > 55


def is_fringe_color(r, g, b, key_mode):
    if key_mode == "green":
        return (g - max(r, b)) > 28
    else:
        return (min(r, b) - g) > 35 and abs(r - b) < 40


def extract_cell_rgba(sheet_rgb, col, row, cols=4, rows=2, key_mode="green",
                      target_h=38, max_w=64):
    sw, sh = sheet_rgb.size
    cw = sw // cols
    ch = sh // rows
    cell = sheet_rgb.crop((col * cw, row * ch, (col + 1) * cw, (row + 1) * ch))
    w, h = cell.size
    px = list(cell.getdata())
    alpha = [255] * (w * h)

    # Flood-fill chroma key from cell borders
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            idx = y * w + x
            if is_key_color(*px[idx], key_mode):
                alpha[idx] = 0
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            idx = y * w + x
            if alpha[idx] and is_key_color(*px[idx], key_mode):
                alpha[idx] = 0
                q.append((x, y))
    while q:
        cx, cy = q.popleft()
        for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            nx, ny = cx + dx, cy + dy
            if 0 <= nx < w and 0 <= ny < h:
                nidx = ny * w + nx
                if alpha[nidx] and is_key_color(*px[nidx], key_mode):
                    alpha[nidx] = 0
                    q.append((nx, ny))

    # Also clear trapped interior chroma-key holes (e.g., between legs/arms)
    for i, (r, g, b) in enumerate(px):
        if alpha[i]:
            if key_mode == "green" and g > 190 and r < 95 and b < 95:
                alpha[i] = 0
            elif key_mode == "magenta" and r > 220 and b > 220 and g < 50:
                alpha[i] = 0

    # Clean 1px chroma-key fringe along opaque borders
    px_mut = list(px)
    for _pass in range(2):
        to_erase, to_ink = [], []
        for y in range(h):
            row_off = y * w
            for x in range(w):
                idx = row_off + x
                if alpha[idx] == 0:
                    continue
                if ((x > 0 and alpha[idx - 1] == 0) or
                    (x + 1 < w and alpha[idx + 1] == 0) or
                    (y > 0 and alpha[idx - w] == 0) or
                    (y + 1 < h and alpha[idx + w] == 0)):
                    r, g, b = px_mut[idx]
                    if is_fringe_color(r, g, b, key_mode):
                        lum = 0.299 * r + 0.587 * g + 0.114 * b
                        if lum > 95:
                            to_erase.append(idx)
                        else:
                            to_ink.append(idx)
        for idx in to_erase:
            alpha[idx] = 0
        for idx in to_ink:
            px_mut[idx] = (12, 8, 20)

    xs = [i % w for i, a in enumerate(alpha) if a > 0]
    ys = [i // w for i, a in enumerate(alpha) if a > 0]
    if not xs:
        raise RuntimeError(f"Empty sprite cell ({col},{row})")
    x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)

    rgba_im = Image.new("RGBA", (w, h))
    rgba_im.putdata([(r, g, b, a) for (r, g, b), a in zip(px_mut, alpha)])
    crop_im = rgba_im.crop((x0, y0, x1 + 1, y1 + 1))

    cw2, ch2 = crop_im.size
    scale = target_h / float(ch2)
    new_w = max(4, int(round(cw2 * scale)))
    new_h = target_h
    if new_w > max_w:
        scale = max_w / float(cw2)
        new_w = max_w
        new_h = max(4, int(round(ch2 * scale)))

    resized = crop_im.resize((new_w, new_h), Image.Resampling.NEAREST)
    rdata = list(resized.getdata())
    clean = [(0, 0, 0, 0) if a < 128 else (r, g, b, 255) for (r, g, b, a) in rdata]
    resized.putdata(clean)
    return resized


def quantize_to_palette16(im_rgba, pal_rgb, add_ink_outline=True):
    """Map RGBA sprite to 16-color ASCII rows using weighted perceptual RGB distance."""
    w, h = im_rgba.size
    data = list(im_rgba.getdata())
    pal_items = list(pal_rgb.items())

    grid = [["." for _ in range(w)] for _ in range(h)]
    for y in range(h):
        for x in range(w):
            r, g, b, a = data[y * w + x]
            if a < 128:
                continue
            # Dark pixels snap directly to ink 'K' for crisp arcade outlines
            if r < 28 and g < 26 and b < 34:
                grid[y][x] = "K"
                continue
            best_sym = "K"
            best_dist = 1e18
            for sym, (pr, pg, pb) in pal_items:
                dr = r - pr
                dg = g - pg
                db = b - pb
                rmean = (r + pr) * 0.5
                dist = ((2.0 + rmean / 256.0) * dr * dr +
                        4.0 * dg * dg +
                        (2.0 + (255.0 - rmean) / 256.0) * db * db)
                if dist < best_dist:
                    best_dist = dist
                    best_sym = sym
            grid[y][x] = best_sym

    if add_ink_outline:
        pw, ph = w + 2, h + 2
        out = [["." for _ in range(pw)] for _ in range(ph)]
        for y in range(h):
            for x in range(w):
                out[y + 1][x + 1] = grid[y][x]
        outline_pts = []
        for y in range(ph):
            for x in range(pw):
                if out[y][x] != ".":
                    continue
                for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                    nx, ny = x + dx, y + dy
                    if 0 <= nx < pw and 0 <= ny < ph:
                        nv = out[ny][nx]
                        if nv not in (".", "K", "G", "Y"):
                            outline_pts.append((x, y))
                            break
        for x, y in outline_pts:
            out[y][x] = "K"
        grid = out

    return ["".join(row) for row in grid]


def render_preview(cells_rows, pal_rgb, out_path, scale=6):
    pad = 8
    max_h = max(len(r) for _, r in cells_rows)
    total_w = sum((len(r[0]) + pad) for _, r in cells_rows) + pad
    img_w = total_w * scale
    img_h = (max_h + 10) * scale
    im = Image.new("RGB", (img_w, img_h), (24, 24, 34))
    draw = ImageDraw.Draw(im)

    cx = pad
    for label, rows in cells_rows:
        w = len(rows[0])
        h = len(rows)
        y_off = (max_h - h) + 2
        draw.line([(cx * scale, (max_h + 2) * scale),
                   ((cx + w) * scale, (max_h + 2) * scale)], fill=(80, 90, 110))
        for y, line in enumerate(rows):
            for x, ch in enumerate(line):
                if ch == ".":
                    continue
                col = pal_rgb.get(ch, (255, 0, 255))
                px = (cx + x) * scale
                py = (y_off + y) * scale
                draw.rectangle([px, py, px + scale - 1, py + scale - 1], fill=col)
        draw.text((cx * scale, (max_h + 3) * scale), label, fill=(220, 225, 240))
        cx += w + pad

    im.save(out_path)
    print(f"Saved preview -> {out_path} ({img_w}x{img_h})")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("sheet", help="Path to sprite sheet image")
    ap.add_argument("--char", default="CHAR_KURO")
    ap.add_argument("--cols", type=int, default=4)
    ap.add_argument("--rows", type=int, default=2)
    ap.add_argument("--key", choices=["green", "magenta"], default="green")
    ap.add_argument("--target-h", type=int, default=38)
    ap.add_argument("--max-w", type=int, default=64)
    ap.add_argument("--no-outline", action="store_true")
    ap.add_argument("--preview", help="Output PNG preview path")
    ap.add_argument("--out-json", help="Optional dump of extracted cells to JSON")
    args = ap.parse_args()

    pal_rgb = load_char_palette(args.char)
    sheet_rgb = Image.open(args.sheet).convert("RGB")
    cells = []
    for r in range(args.rows):
        for c in range(args.cols):
            rgba = extract_cell_rgba(
                sheet_rgb, c, r, cols=args.cols, rows=args.rows,
                key_mode=args.key, target_h=args.target_h, max_w=args.max_w
            )
            rows = quantize_to_palette16(rgba, pal_rgb, add_ink_outline=not args.no_outline)
            label = f"R{r}C{c} {len(rows[0])}x{len(rows)}"
            cells.append((label, rows))
            print(f"  [{label}]")

    if args.preview:
        render_preview(cells, pal_rgb, args.preview)
    if args.out_json:
        with open(args.out_json, "w", encoding="utf-8") as f:
            json.dump([{"label": l, "rows": r} for l, r in cells], f, indent=2)
        print(f"Saved cells -> {args.out_json}")


if __name__ == "__main__":
    main()
