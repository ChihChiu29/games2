#!/usr/bin/env python3
"""
Pack Guandan v3.1 dark hand-drawn art assets into zlib-compressed RGBA .gimg files.
Format: b'GIMG' + uint16_le(w) + uint16_le(h) + zlib.compress(rgba_bytes, 6)
"""
import collections
import os
import struct
import zlib
from PIL import Image, ImageDraw, ImageFilter

ART_SRC = "/home/chih/.gemini/antigravity-cli/brain/93f467b1-69f3-423d-bf75-c7a44f06dd45"
OUT_DIR = "/home/chih/Workspace/git/games2/guandan/assets/art"


def save_gimg(img: Image.Image, out_path: str) -> int:
    rgba = img.convert("RGBA")
    w, h = rgba.size
    raw = rgba.tobytes()
    comp = zlib.compress(raw, 6)
    with open(out_path, "wb") as f:
        f.write(b"GIMG")
        f.write(struct.pack("<HH", w, h))
        f.write(comp)
    return os.path.getsize(out_path)


def flood_remove_bg(img: Image.Image, target_white: bool, tol: int = 38, feather: int = 24) -> Image.Image:
    """
    Flood-fill from the image border to remove pure white or pure black background
    while preserving interior highlights/shadows, with smooth alpha feathering on the boundary.
    """
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()

    def dist(r, g, b):
        if target_white:
            return max(255 - r, 255 - g, 255 - b)
        else:
            return max(r, g, b)

    visited = bytearray(w * h)
    bg_mask = bytearray(w * h)
    q = collections.deque()

    for x in range(w):
        for y in (0, h - 1):
            idx = y * w + x
            if not visited[idx] and dist(*px[x, y][:3]) <= tol:
                visited[idx] = 1
                bg_mask[idx] = 1
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            idx = y * w + x
            if not visited[idx] and dist(*px[x, y][:3]) <= tol:
                visited[idx] = 1
                bg_mask[idx] = 1
                q.append((x, y))

    while q:
        cx, cy = q.popleft()
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h:
                idx = ny * w + nx
                if not visited[idx]:
                    visited[idx] = 1
                    if dist(*px[nx, ny][:3]) <= tol:
                        bg_mask[idx] = 1
                        q.append((nx, ny))

    # Build alpha channel: 0 for bg_mask, smooth transition for near-bg border pixels
    for y in range(h):
        row = y * w
        for x in range(w):
            if bg_mask[row + x]:
                r, g, b, _ = px[x, y]
                px[x, y] = (r, g, b, 0)
            else:
                # Check if adjacent to bg_mask for soft anti-aliased edge
                adj = False
                for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                    if 0 <= nx < w and 0 <= ny < h and bg_mask[ny * w + nx]:
                        adj = True
                        break
                if adj:
                    r, g, b, a = px[x, y]
                    d = dist(r, g, b)
                    if d < tol + feather:
                        na = int(255 * max(0.0, min(1.0, (d - tol * 0.5) / float(feather + tol * 0.5))))
                        px[x, y] = (r, g, b, na)

    # Crop tightly to non-transparent bounding box with small padding
    bbox = rgba.getbbox()
    if bbox:
        pad = 4
        x0 = max(0, bbox[0] - pad)
        y0 = max(0, bbox[1] - pad)
        x1 = min(w, bbox[2] + pad)
        y1 = min(h, bbox[3] + pad)
        rgba = rgba.crop((x0, y0, x1, y1))
    return rgba


def round_corners(img: Image.Image, radius: int) -> Image.Image:
    rgba = img.convert("RGBA")
    w, h = rgba.size
    mask = Image.new("L", (w, h), 0)
    draw = ImageDraw.Draw(mask)
    draw.rounded_rectangle([0, 0, w - 1, h - 1], radius=radius, fill=255)
    rgba.putalpha(mask)
    return rgba


def tint_button_enamel(iron_btn: Image.Image, tr: float, tg: float, tb: float) -> Image.Image:
    """Tint the dark inner enamel of the sculpted iron button while keeping the brass filigree frame intact."""
    img = iron_btn.copy().convert("RGBA")
    w, h = img.size
    px = img.load()
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            # Brass frame has warm golden hue (r > b + 28 and r > 80)
            is_brass = (r - b > 26 and r > 78 and g > 58)
            if not is_brass:
                lum = (r * 0.3 + g * 0.59 + b * 0.11) / 255.0
                nr = int(min(255, r * 0.35 + tr * (0.45 + lum * 1.15)))
                ng = int(min(255, g * 0.35 + tg * (0.45 + lum * 1.15)))
                nb = int(min(255, b * 0.35 + tb * (0.45 + lum * 1.15)))
                px[x, y] = (nr, ng, nb, a)
    return img


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    total = 0

    def pack(name, img):
        nonlocal total
        sz = save_gimg(img, os.path.join(OUT_DIR, name + ".gimg"))
        total += sz
        print(f"  {name}.gimg: {img.size[0]}x{img.size[1]}  ({sz / 1024:.1f} KB)")

    # 1. Fullscreen backgrounds (1280x720)
    bg_title = Image.open(os.path.join(ART_SRC, "bg_title_1798344359944.jpg")).resize((1280, 720), Image.LANCZOS)
    pack("bg_title", bg_title)

    bg_table = Image.open(os.path.join(ART_SRC, "bg_table_1798344356229.jpg")).resize((1280, 720), Image.LANCZOS)
    pack("bg_table", bg_table)

    # 2. Dark tavern UI modal/panel frame (512x288)
    panel = Image.open(os.path.join(ART_SRC, "tavern_ui_panel_frame_fullbleed_1798344627973.jpg")).resize((512, 288), Image.LANCZOS)
    pack("panel_dark", round_corners(panel, 10))

    # 3. Card base templates (more squarish 220x260 with clean rounded corners!)
    card_sz = (220, 260)
    for out_name, src_name in [
        ("card_normal", "card_normal_v2_1798344386408.jpg"),
        ("card_wild",   "card_wild_1798344378189.jpg"),
        ("card_trump",  "card_trump_1798344368595.jpg"),
        ("card_joker",  "crimson_gold_joker_card_template_1798344561652.jpg"),
        ("card_back",   "gothic_tavern_card_back_1798345604644.jpg"),
    ]:
        im = Image.open(os.path.join(ART_SRC, src_name)).resize(card_sz, Image.LANCZOS)
        pack(out_name, round_corners(im, 14))

    # 4. Illustrated card centerpiece sprites (white bg removed -> crisp RGBA!)
    for out_name, src_name, max_h in [
        ("art_king",  "king_court_centerpiece_1798345591661.jpg", 240),
        ("art_queen", "queen_card_centerpiece_1798345588531.jpg", 240),
        ("art_jack",  "jack_buccaneer_centerpiece_1798345624107.jpg", 240),
        ("art_ace",   "vintage_ace_compass_emblem_1798345597436.jpg", 220),
        ("art_joker", "joker_card_illustration_1798345600535.jpg", 240),
    ]:
        im = Image.open(os.path.join(ART_SRC, src_name))
        cut = flood_remove_bg(im, target_white=True, tol=36, feather=22)
        scale = max_h / float(cut.size[1])
        nw = max(1, int(round(cut.size[0] * scale)))
        cut = cut.resize((nw, max_h), Image.LANCZOS)
        pack(out_name, cut)

    # 5. Sculpted non-rectangular game UI buttons (black bg removed -> crisp RGBA!)
    iron_raw = Image.open(os.path.join(ART_SRC, "dark_fantasy_ui_button_plate_1798345588427.jpg"))
    btn_iron = flood_remove_bg(iron_raw, target_white=False, tol=22, feather=18)
    btn_iron = btn_iron.resize((360, 110), Image.LANCZOS)
    pack("btn_iron", btn_iron)
    pack("btn_emerald", tint_button_enamel(btn_iron, 26, 98, 56))
    pack("btn_indigo",  tint_button_enamel(btn_iron, 36, 56, 118))
    pack("btn_amber",   tint_button_enamel(btn_iron, 152, 96, 22))

    crim_raw = Image.open(os.path.join(ART_SRC, "crimson_gold_action_button_1798345607038.jpg"))
    btn_crimson = flood_remove_bg(crim_raw, target_white=False, tol=22, feather=18)
    btn_crimson = btn_crimson.resize((360, 110), Image.LANCZOS)
    pack("btn_crimson", btn_crimson)

    # 6. Hand-drawn character portrait medallions (black bg removed -> circular RGBA!)
    for out_name, src_name in [
        ("avatar_ally", "tavern_rogue_medallion_1798345607259.jpg"),
        ("avatar_west", "rival_pirate_captain_medallion_1798345608036.jpg"),
        ("avatar_east", "rival_medallion_1798345605778.jpg"),
    ]:
        im = Image.open(os.path.join(ART_SRC, src_name))
        cut = flood_remove_bg(im, target_white=False, tol=20, feather=18)
        cut = cut.resize((128, 128), Image.LANCZOS)
        pack(out_name, cut)

    # Remove old uncompressed BMPs
    for fn in os.listdir(OUT_DIR):
        if fn.endswith(".bmp"):
            os.remove(os.path.join(OUT_DIR, fn))

    print(f"Total packed art size: {total / (1024 * 1024):.2f} MiB")


if __name__ == "__main__":
    main()
