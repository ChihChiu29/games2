#!/usr/bin/env python3
"""
Slice generated 3x3 and 4x4 gongbi ink-wash sprite sheets into individual
BMP assets for Linux SDL2 and DOS ASSETS.PAK packing.
"""

import os
import sys
from PIL import Image

BRAIN_DIR = "/home/chih/.gemini/antigravity-cli/brain/ff2a4be0-6291-4c0b-9982-48412c31c3be"

CARD_SHEETS = [
    # Sheet 1 (3x3): indices 0..8
    (os.path.join(BRAIN_DIR, "sanguosha_cards_3x3_grid_1798776885169.jpg"), 3, 3),
    # Sheet 2 (3x3): indices 9..17
    (os.path.join(BRAIN_DIR, "three_kingdoms_tactics_grid_1798776890564.jpg"), 3, 3),
    # Sheet 3 (3x3): indices 18..26
    (os.path.join(BRAIN_DIR, "sgs_cards_grid_3x3_1798776889984.jpg"), 3, 3),
    # Sheet 4 (3x3): indices 27..35
    (os.path.join(BRAIN_DIR, "sanguosha_equipment_3x3_sheet_1798776882611.jpg"), 3, 3),
    # Sheet 5 (3x3): indices 36..37 + 7 UI assets
    (os.path.join(BRAIN_DIR, "three_kingdoms_grid_sheet_1798776886315.jpg"), 3, 3),
]

PORTRAIT_SHEETS = [
    # 0..15 (4x4)
    (os.path.join(BRAIN_DIR, "three_kingdoms_4x4_portraits_1798776962703.jpg"), 4, 4),
    # 16..31 (4x4)
    (os.path.join(BRAIN_DIR, "three_kingdoms_4x4_portraits_batch2_1798776966077.jpg"), 4, 4),
    # 32..47 (4x4)
    (os.path.join(BRAIN_DIR, "three_kingdoms_portraits_4x4_1798776962595.jpg"), 4, 4),
    # 48..56 (3x3)
    (os.path.join(BRAIN_DIR, "three_kingdoms_heroes_grid_3x3_1798776967629.jpg"), 3, 3),
]

UI_NAMES = [
    "card_back",
    "crest_wei",
    "crest_shu",
    "crest_wu",
    "crest_qun",
    "drum",
    "seal",
]


def crop_cell(img: Image.Image, row: int, col: int, rows: int, cols: int, inset_frac: float = 0.035) -> Image.Image:
    w, h = img.size
    cw = w / cols
    ch = h / rows
    mx = cw * inset_frac
    my = ch * inset_frac
    x0 = int(round(col * cw + mx))
    y0 = int(round(row * ch + my))
    x1 = int(round((col + 1) * cw - mx))
    y1 = int(round((row + 1) * ch - my))
    return img.crop((x0, y0, x1, y1))


def fit_aspect_crop(cell: Image.Image, target_w: int, target_h: int) -> Image.Image:
    # Center-crop to target aspect ratio before Lanczos resize so art is never squashed
    sw, sh = cell.size
    target_ar = target_w / target_h
    src_ar = sw / sh
    if src_ar > target_ar:
        nw = int(round(sh * target_ar))
        x0 = (sw - nw) // 2
        cell = cell.crop((x0, 0, x0 + nw, sh))
    elif src_ar < target_ar:
        nh = int(round(sw / target_ar))
        y0 = (sh - nh) // 2
        cell = cell.crop((0, y0, sw, y0 + nh))
    return cell.resize((target_w, target_h), Image.Resampling.LANCZOS)


def main():
    root = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    cards_dir = os.path.join(root, "assets", "art", "cards")
    gens_dir = os.path.join(root, "assets", "art", "portraits")
    ui_dir = os.path.join(root, "assets", "art", "ui")
    os.makedirs(cards_dir, exist_ok=True)
    os.makedirs(gens_dir, exist_ok=True)
    os.makedirs(ui_dir, exist_ok=True)

    # Slice 38 cards + 7 UI icons
    card_idx = 0
    ui_idx = 0
    for path, rows, cols in CARD_SHEETS:
        img = Image.open(path).convert("RGB")
        for r in range(rows):
            for c in range(cols):
                cell = crop_cell(img, r, c, rows, cols, inset_frac=0.035)
                if card_idx < 38:
                    out = fit_aspect_crop(cell, 76, 64)
                    out.save(os.path.join(cards_dir, f"c{card_idx:02d}.bmp"), format="BMP")
                    card_idx += 1
                elif ui_idx < len(UI_NAMES):
                    name = UI_NAMES[ui_idx]
                    sz = (64, 84) if name == "card_back" else (48, 48)
                    out = fit_aspect_crop(cell, sz[0], sz[1])
                    out.save(os.path.join(ui_dir, f"{name}.bmp"), format="BMP")
                    ui_idx += 1
    assert card_idx == 38, f"Expected 38 cards, got {card_idx}"
    assert ui_idx == len(UI_NAMES), f"Expected {len(UI_NAMES)} UI icons, got {ui_idx}"
    print(f"Sliced {card_idx} card illustrations -> {cards_dir}")
    print(f"Sliced {ui_idx} UI emblems -> {ui_dir}")

    # Slice 57 general portraits (64x64)
    gen_idx = 0
    for path, rows, cols in PORTRAIT_SHEETS:
        img = Image.open(path).convert("RGB")
        for r in range(rows):
            for c in range(cols):
                if gen_idx >= 57:
                    break
                cell = crop_cell(img, r, c, rows, cols, inset_frac=0.032)
                out = fit_aspect_crop(cell, 64, 64)
                out.save(os.path.join(gens_dir, f"g{gen_idx:02d}.bmp"), format="BMP")
                gen_idx += 1
    assert gen_idx == 57, f"Expected 57 portraits, got {gen_idx}"
    print(f"Sliced {gen_idx} general portraits -> {gens_dir}")


if __name__ == "__main__":
    main()
