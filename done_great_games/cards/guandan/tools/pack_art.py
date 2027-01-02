#!/usr/bin/env python3
"""
Pack Guandan v3.2 dual-skin art assets (vintage + gothic) into zlib-compressed RGBA .gimg files.
Format: b'GIMG' + uint16_le(w) + uint16_le(h) + zlib.compress(rgba_bytes, 6)
"""
import collections
import os
import struct
import zlib
from PIL import Image, ImageDraw

BRAIN_DIR = "/home/chih/.gemini/antigravity-cli/brain/93f467b1-69f3-423d-bf75-c7a44f06dd45"
VINTAGE_TITLE_SRC = os.path.join(BRAIN_DIR, "vintage_tabletop_title_bg_1798347857439.jpg")
PROJECT_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ART_ROOT = os.path.join(PROJECT_ROOT, "assets", "art")


def fix_alpha_edges(img: Image.Image, pad: int = 2) -> Image.Image:
    """
    Eliminate GPU bilinear texture-edge hairlines (Windows D3D9 / OpenGL / GLES):
    1) Add a transparent safety border (`pad` px) so quad edges never clip opaque texels.
    2) Bleed RGB colors from opaque pixels into adjacent alpha==0 pixels (3 passes)
       so bilinear filtering never interpolates stale #FFFFFF or #000000 background RGB.
    """
    rgba = img.convert("RGBA")
    if pad > 0:
        w, h = rgba.size
        padded = Image.new("RGBA", (w + pad * 2, h + pad * 2), (0, 0, 0, 0))
        padded.paste(rgba, (pad, pad))
        rgba = padded

    w, h = rgba.size
    px = rgba.load()
    # Track which pixels have valid RGB (initially all alpha > 0)
    valid = bytearray(w * h)
    for y in range(h):
        row = y * w
        for x in range(w):
            if px[x, y][3] > 0:
                valid[row + x] = 1

    # 3 passes of 8-neighbor RGB bleed into transparent fringe pixels
    for _ in range(3):
        updates = []
        for y in range(h):
            row = y * w
            for x in range(w):
                if valid[row + x]:
                    continue
                sr = sg = sb = cnt = 0
                for dy in (-1, 0, 1):
                    ny = y + dy
                    if ny < 0 or ny >= h:
                        continue
                    nrow = ny * w
                    for dx in (-1, 0, 1):
                        nx = x + dx
                        if 0 <= nx < w and valid[nrow + nx]:
                            r, g, b, _ = px[nx, ny]
                            sr += r
                            sg += g
                            sb += b
                            cnt += 1
                if cnt > 0:
                    updates.append((x, y, sr // cnt, sg // cnt, sb // cnt))
        if not updates:
            break
        for x, y, r, g, b in updates:
            px[x, y] = (r, g, b, 0)
            valid[y * w + x] = 1

    return rgba


def save_gimg(img: Image.Image, out_path: str, edge_bleed: bool = False) -> int:
    if edge_bleed:
        img = fix_alpha_edges(img, pad=2)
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

    for y in range(h):
        row = y * w
        for x in range(w):
            if bg_mask[row + x]:
                r, g, b, _ = px[x, y]
                px[x, y] = (r, g, b, 0)
            else:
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


def tint_button_wood(base_btn: Image.Image, tr: float, tg: float, tb: float) -> Image.Image:
    """Tint the stained-wood interior of the vintage signboard while preserving the ochre-cream painted border."""
    img = base_btn.copy().convert("RGBA")
    w, h = img.size
    px = img.load()
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            # Painted ochre/cream border lines are noticeably brighter & warm tan
            is_border = (r > 125 and g > 100 and (r - b) > 35)
            if not is_border:
                lum = (r * 0.3 + g * 0.59 + b * 0.11) / 255.0
                nr = int(min(255, r * 0.32 + tr * (0.42 + lum * 1.25)))
                ng = int(min(255, g * 0.32 + tg * (0.42 + lum * 1.25)))
                nb = int(min(255, b * 0.32 + tb * (0.42 + lum * 1.25)))
                px[x, y] = (nr, ng, nb, a)
    return img


def pack_vintage():
    out_dir = os.path.join(ART_ROOT, "vintage")
    os.makedirs(out_dir, exist_ok=True)
    total = 0

    def pack(name, img, edge_bleed=True):
        nonlocal total
        sz = save_gimg(img, os.path.join(out_dir, name + ".gimg"), edge_bleed=edge_bleed)
        total += sz
        print(f"  [vintage] {name}.gimg: {img.size[0]}x{img.size[1]}  ({sz / 1024:.1f} KB)")

    # 1. Backgrounds (full-bleed opaque, no transparent pad)
    pack("bg_title", Image.open(VINTAGE_TITLE_SRC).resize((1280, 720), Image.LANCZOS), edge_bleed=False)
    pack("bg_table", Image.open(os.path.join(BRAIN_DIR, "vintage_tavern_card_table_bg_1798347917149.jpg")).resize((1280, 720), Image.LANCZOS), edge_bleed=False)

    # 2. Woodblock modal panel
    panel = Image.open(os.path.join(BRAIN_DIR, "woodblock_modal_panel_bg_1798347915436.jpg")).resize((512, 288), Image.LANCZOS)
    pack("panel_dark", round_corners(panel, 10))

    # 3. Card base templates (220x260 squarish with clean rounded corners)
    card_sz = (220, 260)
    for out_name, src_name in [
        ("card_normal", "bang_card_base_template_1798347853930.jpg"),
        ("card_trump",  "bang_card_base_template_1798347860955.jpg"),
        ("card_wild",   "bang_card_template_blank_1798347855314.jpg"),
        ("card_joker",  "bang_card_base_template_1798347915893.jpg"),
        ("card_back",   "bang_card_back_1798347854758.jpg"),
    ]:
        im = Image.open(os.path.join(BRAIN_DIR, src_name)).resize(card_sz, Image.LANCZOS)
        pack(out_name, round_corners(im, 14))

    # 4. Abstract hand-carved woodcut card icons (white bg -> transparent RGBA)
    for out_name, src_name, max_h in [
        ("art_king",  "king_woodcut_symbol_1798348628661.jpg", 200),
        ("art_queen", "queen_crescent_lotus_stamp_1798348644924.jpg", 190),
        ("art_jack",  "jack_woodcut_symbol_1798348639695.jpg", 200),
        ("art_ace",   "ace_compass_sunburst_woodcut_1798348625649.jpg", 195),
        ("art_joker", "joker_woodcut_symbol_1798348631992.jpg", 205),
    ]:
        im = Image.open(os.path.join(BRAIN_DIR, src_name))
        cut = flood_remove_bg(im, target_white=True, tol=30, feather=20)
        scale = max_h / float(max(cut.size[0], cut.size[1]))
        nw = max(1, int(round(cut.size[0] * scale)))
        nh = max(1, int(round(cut.size[1] * scale)))
        cut = cut.resize((nw, nh), Image.LANCZOS)
        pack(out_name, cut)

    # 5. Circular hand-crafted wood & wax-seal game tokens (sole UI button style!)
    wood_raw = Image.open(os.path.join(BRAIN_DIR, "vintage_wooden_game_token_1798348626750.jpg"))
    coin_iron = flood_remove_bg(wood_raw, target_white=False, tol=20, feather=16).resize((160, 160), Image.LANCZOS)
    seal_raw = Image.open(os.path.join(BRAIN_DIR, "vintage_wax_seal_token_1798348628139.jpg"))
    coin_crimson = flood_remove_bg(seal_raw, target_white=False, tol=20, feather=16).resize((160, 160), Image.LANCZOS)
    coin_emerald = tint_button_wood(coin_iron, 42, 96, 60)
    coin_indigo  = tint_button_wood(coin_iron, 46, 68, 108)
    coin_amber   = tint_button_wood(coin_iron, 152, 104, 34)
    grey_l = coin_iron.convert("L").point(lambda p: min(255, int(p * 0.95 + 18)))
    coin_grey = Image.merge("RGBA", (grey_l, grey_l, grey_l, coin_iron.split()[3]))

    for cname, cimg in [
        ("coin_iron", coin_iron),
        ("coin_crimson", coin_crimson),
        ("coin_emerald", coin_emerald),
        ("coin_indigo", coin_indigo),
        ("coin_amber", coin_amber),
        ("coin_grey", coin_grey),
    ]:
        pack(cname, cimg)

    # 6. Abstract woodcut AI portrait stamps
    for out_name, src_name in [
        ("avatar_ally", "woodcut_owl_lantern_token_1798350269865.jpg"),
        ("avatar_west", "woodcut_bowler_anchor_token_1798350257265.jpg"),
        ("avatar_east", "woodcut_token_fan_moon_1798350258474.jpg"),
    ]:
        im = Image.open(os.path.join(BRAIN_DIR, src_name))
        cut = flood_remove_bg(im, target_white=False, tol=22, feather=16)
        cut = cut.resize((128, 128), Image.LANCZOS)
        pack(out_name, cut)

    # 7. Refresh Switch icon (256x256 JPEG) to matching vintage woodcut crown & compass
    icon_im = Image.open(os.path.join(BRAIN_DIR, "switch_icon_crown_compass_1798350258019.jpg")).convert("RGB").resize((256, 256), Image.LANCZOS)
    icon_im.save(os.path.join(PROJECT_ROOT, "assets", "icon.jpg"), "JPEG", quality=92)

    # 8. Bespoke calligraphic (ZH) & carved-woodblock (EN) title logos (pure black -> smooth luminance alpha)
    def black_bg_to_alpha(im: Image.Image, target_h: int) -> Image.Image:
        rgba = im.convert("RGBA")
        w, h = rgba.size
        px = rgba.load()
        for y in range(h):
            for x in range(w):
                r, g, b, _ = px[x, y]
                mx = max(r, g, b)
                if mx <= 14:
                    px[x, y] = (0, 0, 0, 0)
                elif mx < 64:
                    a = int(255 * (mx - 14) / 50.0)
                    # Un-premultiply slightly to avoid dark fringe
                    s = 255.0 / max(1.0, float(a))
                    px[x, y] = (min(255, int(r * s)), min(255, int(g * s)), min(255, int(b * s)), a)
        bbox = rgba.getbbox()
        if bbox:
            pad = 4
            rgba = rgba.crop((max(0, bbox[0] - pad), max(0, bbox[1] - pad), min(w, bbox[2] + pad), min(h, bbox[3] + pad)))
        scale = target_h / float(rgba.size[1])
        return rgba.resize((max(1, int(round(rgba.size[0] * scale))), target_h), Image.LANCZOS)

    pack("title_zh", black_bg_to_alpha(Image.open(os.path.join(BRAIN_DIR, "guandan_calligraphy_logo_1798357382847.jpg")), 148))
    pack("title_en", black_bg_to_alpha(Image.open(os.path.join(BRAIN_DIR, "guandan_title_logo_1798357383892.jpg")), 108))

    print(f"Total [vintage] size: {total / (1024 * 1024):.2f} MiB")


if __name__ == "__main__":
    pack_vintage()
