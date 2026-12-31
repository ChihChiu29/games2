#!/usr/bin/env python3
"""
Pack authentic Game Boy Color (GBC) Double Dragon pixel art into VGA Mode 13h C assets.
Pure PIL + stdlib (no numpy). Uses NEAREST sampling for crisp chunky GBC pixels +
1:1 hand-crafted GBC sprites for all 7 weapons, 2-frame crescent Dragon Chi Wave, and slash arc.
"""
import math
import os
from collections import deque
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC_DIR = os.path.join(ROOT, "assets_src")
OUT_H = os.path.join(ROOT, "src", "core", "assets_data.h")
OUT_C = os.path.join(ROOT, "src", "core", "assets_data.c")

# Fixed 48 GBC UI/HUD/VFX colors (indices 0..47, matching ddrage.h)
FIXED_PAL = [
    (  0,   0,   0), # 0: TRANSP
    ( 12,  12,  20), # 1: BLACK
    (248, 248, 240), # 2: WHITE
    (240, 224, 176), # 3: CREAM
    (248, 208, 168), (232, 168, 120), (184, 112,  72), (120,  64,  40), # 4..7 Skin
    (112, 192, 248), ( 48, 120, 232), ( 24,  72, 168), ( 16,  40, 104), # 8..11 Blue
    (248, 128, 112), (232,  48,  48), (168,  24,  32), ( 96,  16,  24), # 12..15 Red
    (152, 248, 120), ( 64, 200,  72), ( 32, 136,  48), ( 16,  72,  32), # 16..19 Green
    (208, 136, 248), (144,  72, 208), ( 96,  40, 144), ( 56,  20,  88), # 20..23 Purple
    (248, 248, 128), (248, 200,  40), (192, 136,  24), (120,  80,  16), # 24..27 Gold
    (176, 248, 248), ( 64, 224, 240), ( 24, 144, 184), ( 16,  80, 112), # 28..31 Cyan
    (208, 144,  96), (160,  88,  56), (112,  56,  36), ( 64,  32,  24), # 32..35 Brown
    (200, 204, 212), (136, 140, 152), ( 80,  84,  96), ( 44,  46,  56), # 36..39 Gray
    ( 24,  28,  64), ( 48,  44,  96), (112,  64, 104), ( 32,  28,  52), # 40..43 Sky
    (248, 216,  88), (248, 136,  32), (200,  64,  16), (248,  72, 184), # 44..47 Flame/Magenta
]

# Helper to compile 1:1 ASCII GBC pixel art grids into (w, h, [idx...])
CHAR_TO_COL = {
    '.': 0,   # TRANSP
    'K': 1,   # BLACK outline
    'W': 2,   # WHITE
    'C': 3,   # CREAM
    'b': 32,  # BRWN_HI
    'B': 33,  # BRWN_MID
    'd': 34,  # BRWN_SHD
    'g': 36,  # GRAY_HI
    'G': 37,  # GRAY_MID
    's': 38,  # GRAY_SHD
    'r': 12,  # RED_HI
    'R': 13,  # RED_MID
    'x': 14,  # RED_SHD
    'y': 24,  # GOLD_HI
    'Y': 25,  # GOLD_MID
    'o': 45,  # ORG_MID
    'c': 28,  # CYAN_HI
    'Q': 29,  # CYAN_MID
    'q': 30,  # CYAN_SHD
    'p': 20,  # PURP_HI
    'P': 21,  # PURP_MID
    'v': 22,  # PURP_SHD
    'e': 16,  # GRN_HI
    'E': 17,  # GRN_MID
}

def parse_ascii_sprite(rows):
    h = len(rows)
    w = len(rows[0])
    data = []
    for r in rows:
        assert len(r) == w, f"Row length mismatch: {len(r)} != {w}"
        for ch in r:
            data.append(CHAR_TO_COL[ch])
    return (w, h, data)

# 1:1 Hand-crafted GBC Pixel Art Sprites (ZERO rectangles!)
HAND_SPRITES = {
    # 2-frame animated Crescent Dragon Chi Wave (facing RIGHT, 20x22)
    "WAVE_0": parse_ascii_sprite([
        "......KKKKK.........",
        "....KKqQQcWK........",
        ".....KKqQcWWK.......",
        ".......KqQWWcK......",
        "....KK..KqQcWWK.....",
        "....KQK..KqQWWcK....",
        ".....KK...KqQcWWK...",
        "..KK.......KqQWWcK..",
        "..KQK......KqQcWWK..",
        "...KK.......KqQWWcK.",
        ".....KK.....KqQWWcK.",
        ".....KQK....KqQWWcK.",
        "...KK.......KqQWWcK.",
        "..KQK......KqQcWWK..",
        "..KK.......KqQWWcK..",
        ".....KK...KqQcWWK...",
        "....KQK..KqQWWcK....",
        "....KK..KqQcWWK.....",
        ".......KqQWWcK......",
        ".....KKqQcWWK.......",
        "....KKqQQcWK........",
        "......KKKKK.........",
    ]),
    "WAVE_1": parse_ascii_sprite([
        ".......KKKKK........",
        ".....KKqQQcWK.......",
        "......KKqQcWWK......",
        "..KK....KqQWWcK.....",
        "..KQK....KqQcWWK....",
        "...KK.....KqQWWcK...",
        "......KK...KqQcWWK..",
        "......KQK..KqQWWcK..",
        ".KK....KK..KqQcWWK..",
        ".KQK........KqQWWcK.",
        "..KK........KqQWWcK.",
        "..KK........KqQWWcK.",
        ".KQK........KqQWWcK.",
        ".KK....KK..KqQcWWK..",
        "......KQK..KqQWWcK..",
        "......KK...KqQcWWK..",
        "...KK.....KqQWWcK...",
        "..KQK....KqQcWWK....",
        "..KK....KqQWWcK.....",
        "......KKqQcWWK......",
        ".....KKqQQcWK.......",
        ".......KKKKK........",
    ]),
    # Curved pixel-art weapon slash arc (facing RIGHT, 14x22)
    "SLASH_ARC": parse_ascii_sprite([
        "..KKKK........",
        ".KWWcKK.......",
        "..KKWWcK......",
        "....KWWcK.....",
        ".....KWWcK....",
        "......KWWcK...",
        ".......KWWcK..",
        "........KWWcK.",
        "........KWWcK.",
        ".........KWWcK",
        ".........KWWcK",
        ".........KWWcK",
        ".........KWWcK",
        "........KWWcK.",
        "........KWWcK.",
        ".......KWWcK..",
        "......KWWcK...",
        ".....KWWcK....",
        "....KWWcK.....",
        "..KKWWcK......",
        ".KWWcKK.......",
        "..KKKK........",
    ]),
    # 7 Distinct GBC Weapons (angled cleanly so they look great on ground AND in Billy's hand!)
    "WPN_BAT": parse_ascii_sprite([
        "...........KKKK.",
        "..........KbbbBK",
        ".........KbbBBdK",
        "........KbbBBdK.",
        ".......KbbBBdK..",
        "......KbbBBdK...",
        ".....KbbBBdK....",
        "....KbbBBdK.....",
        "...KBBBdK.......",
        "..KBBdK.........",
        ".KCCK...........",
        ".KCK............",
        "KCCK............",
        "KK..............",
    ]),
    "WPN_PIPE": parse_ascii_sprite([
        "...........KKKK.",
        "..........KWWgGK",
        ".........KWgGsK.",
        "........KWgGsK..",
        ".......KWgGsK...",
        "......KWgGsK....",
        ".....KWgGsK.....",
        "....KWgGsK......",
        "...KWgGsK.......",
        "..KWgGsK........",
        ".KWgGsK.........",
        "KWgGsK..........",
        "KGGsK...........",
        ".KKK............",
    ]),
    "WPN_WHIP": parse_ascii_sprite([
        ".....KKKKKK.....",
        "...KKpPPvvPK....",
        "..KpPvcKKKpPK...",
        ".KpPvK....KpPK..",
        ".KpPK..KK..KvK..",
        "..KvK.KpPK.KvK..",
        "...KK.KvK..KpK..",
        ".....KpK..KpK...",
        "....KpK..KpK....",
        "...KBBKKpPK.....",
        "..KBdKKvKK......",
        ".KBdK...........",
        "KbdK............",
        "KKK.............",
    ]),
    "WPN_KATANA": parse_ascii_sprite([
        "..............KK",
        ".............KWK",
        "............KWWK",
        "...........KWgK.",
        "..........KWgK..",
        ".........KWgK...",
        "........KWgK....",
        ".......KWgK.....",
        "......KWgK......",
        ".....KWgK.......",
        "...KKWgK........",
        "..KYYYK.........",
        "..KRRYK.........",
        ".KRRK...........",
        "KRRK............",
        "KKK.............",
    ]),
    "WPN_HALBERD": parse_ascii_sprite([
        "...........KKKK.",
        "..........KWWgGK",
        ".........KWWgGKK",
        "........KYYyWWgK",
        ".......KYYyKWWGK",
        "......KBBdK.KGGK",
        ".....KBBdK...KK.",
        "....KBBdK.......",
        "...KBBdK........",
        "..KBBdK.........",
        ".KBBdK..........",
        "KBBdK...........",
        "KRRK............",
        "KKK.............",
    ]),
    "WPN_LASER": parse_ascii_sprite([
        "..............KK",
        ".............KcK",
        "............KcWK",
        "...........KcWQK",
        "..........KcWQK.",
        ".........KcWQK..",
        "........KcWQK...",
        ".......KcWQK....",
        "......KcWQK.....",
        ".....KcWQK......",
        "...KKgGKK.......",
        "..KggGK.........",
        ".KgGsK..........",
        "KGGsK...........",
        "KssK............",
        "KKK.............",
    ]),
    # 1:1 Crisp GBC Props (bold 1px black outlines, flat 3-4 tone GBC shading!)
    "PROP_CRATE": parse_ascii_sprite([
        "KKKKKKKKKKKKKKKKKKKK",
        "KbbbbbbbbbbbbbbbbbbK",
        "KbKKKKKKKKKKKKKKKKdK",
        "KbKbbBBBBBBBBBBddKdK",
        "KbKbKBBbbbbBBddKdKdK",
        "KbKbbKBBBBBBddKddKdK",
        "KbKBBbKBBBBddKdddKdK",
        "KbKBBBbKBBddKddddKdK",
        "KbKBBBBbKddKdddddKdK",
        "KbKBBBBbKddKdddddKdK",
        "KbKBBBbKBBddKddddKdK",
        "KbKBBbKBBBBddKdddKdK",
        "KbKbbKBBBBBBddKddKdK",
        "KbKbKBBbbbbBBddKdKdK",
        "KbKbbBBBBBBBBBBddKdK",
        "KbKKKKKKKKKKKKKKKKdK",
        "KddddddddddddddddddK",
        "KKKKKKKKKKKKKKKKKKKK",
    ]),
    "PROP_BARREL": parse_ascii_sprite([
        "...KKKKKKKKKK...",
        ".KKggGGGGGGssKK.",
        "KgGWWWWGGGGGGssK",
        "KKKKKKKKKKKKKKKK",
        "KrRRrrrrrrrrRRxK",
        "KrRRrrrrrrrrRRxK",
        "KggGGGGGGGGGGssK",
        "KKKKKKKKKKKKKKKK",
        "KyyYYYYYYYYYYooK",
        "KyyYYYYYYYYYYooK",
        "KyyYYYYYYYYYYooK",
        "KKKKKKKKKKKKKKKK",
        "KggGGGGGGGGGGssK",
        "KrRRrrrrrrrrRRxK",
        "KrRRrrrrrrrrRRxK",
        "KrRRrrrrrrrrRRxK",
        "KggGGGGGGGGGGssK",
        "KrRRrrrrrrrrRRxK",
        "KxxxxxxxxxxxxxxK",
        ".KKKKKKKKKKKKKK.",
    ]),
    "PROP_TV": parse_ascii_sprite([
        "....KK........KK....",
        "....KWK......KWK....",
        ".....KgK....KgK.....",
        "......KgK..KgK......",
        ".......KggGK........",
        ".KKKKKKKKKKKKKKKKKK.",
        "KgggggggggggggggggsK",
        "KgKKKKKKKKKKKKKggGsK",
        "KgKWWccccQQQQqKgKysK",
        "KgKWcccQQQQQQqKgKKsK",
        "KgKccQQQQQQQQqKgKRsK",
        "KgKQQQQQQQQQQqKgKKsK",
        "KgKQQQQQQQQqqqKgGgsK",
        "KgKQQQQQQqqqqqKgGgsK",
        "KgKKKKKKKKKKKKKggGsK",
        "KssssssssssssssssssK",
        ".KKKKKKKKKKKKKKKKKK.",
        "..KKK..........KKK..",
        "..KKK..........KKK..",
    ]),
    "PROP_CHICKEN": parse_ascii_sprite([
        "..............KKK..",
        ".............KWWWK.",
        "....KKKKKK...KWWCK.",
        "..KKyyYYooKK.KCKK..",
        ".KyyYYYYooooKKCK...",
        "KyyYYYYooooooBK....",
        "KYYYYooooooBBdK....",
        "KYYooooooBBBBdK....",
        ".KoooooBBBBddK.....",
        "KKKKKKKKKKKKKKKKKK.",
        "KWWWWWWWWWWWWWWWWgK",
        ".KggggggggggggggGK.",
        "..KKKKKKKKKKKKKKK..",
    ]),
    "PROP_APPLE": parse_ascii_sprite([
        "......KKKeK..",
        ".....KBeEeK..",
        "....KKKeeeK..",
        "..KKrRRKKK...",
        ".KrWWRRRRKK..",
        "KrWWRRRRRRRK.",
        "KrRRRRRRRRxK.",
        "KrRRRRRRRRxK.",
        ".KRRRRRRxxK..",
        ".KRRRRRxxxK..",
        "..KKRRxxKK...",
        "....KKKK.....",
    ]),
    "PROP_STAR": parse_ascii_sprite([
        ".......KK.......",
        "......KyyK......",
        "......KyyK......",
        ".....KyyYYK.....",
        "KKKKKyyYYYYKKKKK",
        "KyyyyyyyyYYYYooK",
        ".KyyyyYYYYYYooK.",
        "..KyyYYYYYYooK..",
        "...KYYYYYYooK...",
        "...KYYYYYYooK...",
        "..KYYYYooYYooK..",
        "..KYYYooKKooYK..",
        ".KYYooKK..KKooK.",
        ".KooKK......KKK.",
        ".KKK............",
    ]),
    "WPN_DYNAMITE": parse_ascii_sprite([
        ".........yWy..",
        "........yooy..",
        ".......KKy....",
        "......KCK.....",
        ".....KKK......",
        "...KKrRrKK....",
        "..KrRrKrRrK...",
        "..KRRRKKKKK...",
        "..KKKKKRRRK...",
        "..KrRrKrRrK...",
        "..KRRxKRRxK...",
        "..KRRxKRRxK...",
        "...KKKKKKK....",
        "..............",
    ]),
}

def is_magenta(r, g, b):
    return (r > 155 and b > 155 and g < 125 and (min(r, b) - g) > 55 and abs(r - b) < 42)

def extract_cell_rgba(sheet_img, col, row, cols=4, rows=2, target_h=38, max_w=54, crop_head_portrait=False):
    sw, sh = sheet_img.size
    cw, ch = sw // cols, sh // rows
    pad = 4
    cell = sheet_img.crop((col * cw + pad, row * ch + pad, (col + 1) * cw - pad, (row + 1) * ch - pad)).convert("RGB")
    w, h = cell.size
    px = list(cell.getdata())
    alpha = [255] * (w * h)

    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            idx = y * w + x
            if is_magenta(*px[idx]):
                alpha[idx] = 0
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            idx = y * w + x
            if alpha[idx] and is_magenta(*px[idx]):
                alpha[idx] = 0
                q.append((x, y))
    while q:
        cx, cy = q.popleft()
        for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            nx, ny = cx + dx, cy + dy
            if 0 <= nx < w and 0 <= ny < h:
                nidx = ny * w + nx
                if alpha[nidx] and is_magenta(*px[nidx]):
                    alpha[nidx] = 0
                    q.append((nx, ny))

    # Clear ONLY pure #FF00FF enclosed chroma-key holes (never Williams's purple vest!)
    for i, (r, g, b) in enumerate(px):
        if alpha[i] and r > 235 and b > 235 and g < 35 and abs(r - b) < 18:
            alpha[i] = 0

    # 1-pass border defringe ONLY for pure chroma-key pink (never purple clothing!)
    px_mut = list(px)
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
                if (min(r, b) - g) > 45 and abs(r - b) < 35:
                    if r > 170 and b > 170 and g < 95:
                        to_erase.append(idx)
                    elif r < 110 and b < 110:
                        to_ink.append(idx)
    for idx in to_erase:
        alpha[idx] = 0
    for idx in to_ink:
        px_mut[idx] = (12, 12, 20)

    xs = [i % w for i, a in enumerate(alpha) if a > 0]
    ys = [i // w for i, a in enumerate(alpha) if a > 0]
    if not xs:
        raise RuntimeError(f"Empty sprite cell ({col},{row})")
    x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)

    rgba_im = Image.new("RGBA", (w, h))
    rgba_im.putdata([(r, g, b, a) for (r, g, b), a in zip(px_mut, alpha)])
    crop_im = rgba_im.crop((x0, y0, x1 + 1, y1 + 1))

    if crop_head_portrait:
        # Take upper-middle square around Billy's GBC head & headband on cobalt blue bg
        cw2, ch2 = crop_im.size
        side = int(ch2 * 0.56)
        hx0 = max(0, (cw2 - side) // 2 + 2)
        hy0 = 0
        head = crop_im.crop((hx0, hy0, min(cw2, hx0 + side), min(ch2, hy0 + side)))
        bg = Image.new("RGBA", head.size, (24, 72, 168, 255))
        bg.alpha_composite(head)
        return bg.resize((22, 22), Image.Resampling.NEAREST)

    cw2, ch2 = crop_im.size
    scale = target_h / float(ch2)
    new_w = max(4, int(round(cw2 * scale)))
    new_h = target_h
    if new_w > max_w:
        scale = max_w / float(cw2)
        new_w = max_w
        new_h = max(4, int(round(ch2 * scale)))

    # NEAREST keeps authentic chunky GBC pixels & crisp black outlines (zero new fringe!)
    resized = crop_im.resize((new_w, new_h), Image.Resampling.NEAREST)
    rdata = list(resized.getdata())
    clean = [(0, 0, 0, 0) if a < 128 else (r, g, b, 255) for (r, g, b, a) in rdata]
    resized.putdata(clean)
    return resized

def main():
    title_im = Image.open(os.path.join(SRC_DIR, "title_raw.jpg")).convert("RGB")
    bg_im = Image.open(os.path.join(SRC_DIR, "stage1_bg_raw.jpg")).convert("RGB")
    billy_sh = Image.open(os.path.join(SRC_DIR, "billy_sheet_raw.jpg")).convert("RGB")
    enemy_sh = Image.open(os.path.join(SRC_DIR, "enemies_sheet_raw.jpg")).convert("RGB")

    # Fit title to 320x200 with NEAREST for crisp chunky GBC pixels
    tw, th = title_im.size
    target_ratio = 320.0 / 200.0
    if (tw / float(th)) > target_ratio:
        new_tw = int(round(th * target_ratio))
        left = (tw - new_tw) // 2
        title_crop = title_im.crop((left, 0, left + new_tw, th))
    else:
        title_crop = title_im
    title_320 = title_crop.resize((320, 200), Image.Resampling.NEAREST)
    # Align Title Billy's colors with in-game Billy (red gloves + blue sleeveless gi)
    tpx = title_320.load()
    for y in range(95, 140):
        for x in range(175, 228):
            r, g, b = tpx[x, y]
            # White/cream undershirt inside torso (x=196..210, y=102..130) -> cobalt blue gi
            if 196 <= x <= 212 and 100 <= y <= 130 and r > 185 and g > 185 and b > 180:
                tpx[x, y] = (48, 120, 232)
            # Dark gray gloves (left glove x=177..194 y=96..118, right glove x=204..220 y=100..120) -> red gloves
            elif ((177 <= x <= 194 and 96 <= y <= 118) or (204 <= x <= 220 and 100 <= y <= 120)):
                if 32 <= r <= 120 and 32 <= g <= 120 and 36 <= b <= 130 and abs(r - g) < 22 and abs(g - b) < 25:
                    tpx[x, y] = (232, 48, 48) if r > 65 else (168, 24, 32)

    # Full 1600x172 non-repeating 5-Zone Game Boy Double Dragon Stage Map!
    # Built in clean 4-shade luminance values so it looks razor-sharp in DMG-01 / Pocket / Light monochrome:
    #   S0 = deepest ink (12,12,20), S1 = dark olive (72,72,72), S2 = mid lime (156,156,156), S3 = bright LCD (244,244,244)
    S0 = (12, 12, 20)
    S1 = (76, 76, 76)
    S2 = (160, 160, 160)
    S3 = (244, 244, 244)

    bw_raw, bh_raw = bg_im.size
    upper_raw = bg_im.crop((0, 0, bw_raw, int(bh_raw * 0.76)))
    zone0_up = upper_raw.resize((320, 114), Image.Resampling.NEAREST)

    bg_1600 = Image.new("RGB", (1600, 172), S3)
    bpx = bg_1600.load()

    def b_rect(x0, y0, w, h, rgb):
        for yy in range(max(0, y0), min(172, y0 + h)):
            for xx in range(max(0, x0), min(1600, x0 + w)):
                bpx[xx, yy] = rgb

    def b_box(x0, y0, w, h, fill, border=S0):
        b_rect(x0, y0, w, h, border)
        if w > 2 and h > 2:
            b_rect(x0 + 1, y0 + 1, w - 2, h - 2, fill)

    def b_dither_sky(x_start, x_end):
        b_rect(x_start, 0, x_end - x_start, 24, S3)
        for yy in range(24, 30):
            for xx in range(x_start, x_end):
                bpx[xx, yy] = S2 if ((xx + yy) & 1) else S3
        b_rect(x_start, 30, x_end - x_start, 84, S2)

    def b_bricks(x0, y0, w, h, face=S2, mortar=S0):
        b_rect(x0, y0, w, h, face)
        for yy in range(y0, y0 + h, 6):
            b_rect(x0, yy, w, 1, mortar)
            stag = 6 if (((yy - y0) // 6) & 1) else 0
            for xx in range(x0 + stag, x0 + w, 12):
                b_rect(xx, yy, 1, min(6, y0 + h - yy), mortar)

    def b_text(x0, y0, txt, col):
        GLYPHS = {
            'A':["0110","1001","1111","1001","1001"], 'B':["1110","1001","1110","1001","1110"],
            'C':["0111","1000","1000","1000","0111"], 'D':["1110","1001","1001","1001","1110"],
            'E':["1111","1000","1110","1000","1111"], 'G':["0111","1000","1011","1001","0111"],
            'K':["1001","1010","1100","1010","1001"], 'L':["1000","1000","1000","1000","1111"],
            'N':["1001","1101","1011","1001","1001"], 'O':["0110","1001","1001","1001","0110"],
            'R':["1110","1001","1110","1010","1001"], 'S':["0111","1000","0110","0001","1110"],
            'U':["1001","1001","1001","1001","0110"], '4':["1001","1001","1111","0001","0001"],
            ' ':["0000","0000","0000","0000","0000"],
        }
        cx = x0
        for ch in txt:
            g = GLYPHS.get(ch, GLYPHS[' '])
            for ry, row_s in enumerate(g):
                for rx, c in enumerate(row_s):
                    if c == '1' and 0 <= cx + rx < 1600 and 0 <= y0 + ry < 172:
                        bpx[cx + rx, y0 + ry] = col
            cx += 5

    # === ZONE 1 (0..320): BILLY'S DOJO GARAGE, STREET LAMP & PARKED RETRO CAR ===
    # Paint unified continuous GB dithered sky across ALL 1600px first -> ZERO vertical sky seam!
    b_dither_sky(0, 1600)
    z0px = zone0_up.load()
    for yy in range(114):
        if yy < 30:
            continue  # Unconditionally keep unified sky & dither band across 0..1600!
        for xx in range(320):
            r, g, b = z0px[xx, yy]
            # Keep Zone 0's buildings/DOJO/fire-escape/city silhouettes, let unified sky show above rooflines!
            is_blue_sky = (b > 200 and r < 140 and g > 130)
            is_purp_sky = (r > 130 and b > 200 and g < 100)
            if yy < 58 and (is_blue_sky or is_purp_sky):
                continue
            bpx[xx, yy] = (r, g, b)
    # Street lamp post at x=14
    b_rect(14, 48, 3, 66, S0); b_rect(15, 48, 1, 66, S2)
    b_rect(10, 44, 11, 5, S0); b_rect(11, 45, 9, 3, S3)
    # Parked GB retro street car silhouette near garage curb (x=244..304, y=90..114)
    b_box(254, 90, 36, 12, S2, S0)
    b_box(258, 92, 12, 7, S3, S0); b_box(274, 92, 12, 7, S3, S0)
    b_box(244, 100, 60, 12, S1, S0)
    b_rect(246, 103, 56, 2, S2)
    b_box(252, 107, 10, 7, S0, S0); b_rect(255, 109, 4, 3, S2)
    b_box(286, 107, 10, 7, S0, S0); b_rect(289, 109, 4, 3, S2)

    # === ZONE 2 (320..640): BROKEN CHAIN-LINK FENCE & CONSTRUCTION SCAFFOLDING ===
    b_dither_sky(320, 640)
    # Distant city skyline + tall construction crane
    for bx, bw, bh in [(330,36,42),(374,28,58),(410,44,34),(520,38,52),(568,46,64),(618,22,40)]:
        b_rect(bx, 114 - bh, bw, bh, S1)
        for wy in range(114 - bh + 4, 104, 8):
            for wx in range(bx + 4, bx + bw - 4, 7):
                b_rect(wx, wy, 3, 4, S3)
    # Crane tower + horizontal jib (x=462..560)
    b_rect(468, 22, 8, 92, S0); b_rect(470, 24, 4, 88, S1)
    b_rect(438, 22, 120, 6, S0); b_rect(440, 24, 116, 2, S3)
    b_rect(534, 28, 2, 34, S0); b_box(526, 62, 18, 8, S2, S0) # hanging girder!
    # Diamond chain-link fence across y=66..114 with a smashed-open alley gap (x=460..510)
    for fx in range(320, 640):
        if 462 <= fx <= 508:
            continue
        for fy in range(68, 114):
            if ((fx + fy) % 6 == 0) or ((fx - fy) % 6 == 0):
                bpx[fx, fy] = S0
    b_rect(320, 66, 142, 3, S0); b_rect(320, 67, 142, 1, S3)
    b_rect(509, 66, 131, 3, S0); b_rect(509, 67, 131, 1, S3)
    for px in (322, 368, 414, 460, 510, 558, 606, 637):
        b_rect(px, 64, 3, 50, S0); b_rect(px + 1, 65, 1, 48, S2)
    # Construction scaffolding & DANGER barricade on right (x=548..628)
    b_box(550, 44, 76, 70, S1, S0)
    b_bricks(552, 46, 72, 66, S2, S0)
    b_box(562, 54, 52, 12, S3, S0)
    b_text(569, 58, "DANGER", S0)
    b_box(340, 98, 44, 16, S3, S0)
    for sx in range(342, 382, 8):
        b_rect(sx, 100, 4, 12, S0)

    # === ZONE 3 (640..960): ELEVATED STEEL BRIDGE & ARCADE STOREFRONT ===
    b_dither_sky(640, 960)
    # Brick tenement + ARCADE storefront behind bridge
    b_bricks(640, 42, 150, 72, S2, S0)
    b_bricks(790, 50, 170, 64, S2, S0)
    b_rect(640, 40, 150, 3, S0); b_rect(790, 48, 170, 3, S0)
    # Overhead riveted steel train bridge spanning x=640..960 at y=16..38!
    b_rect(640, 16, 320, 22, S0)
    b_rect(640, 18, 320, 4, S2)
    b_rect(640, 32, 320, 4, S1)
    for tx in range(644, 956, 20):
        b_rect(tx, 22, 3, 10, S1)
        for d in range(10):
            bpx[tx + 3 + d, 22 + d] = S2
            bpx[tx + 17 - d, 22 + d] = S2
    # Massive concrete bridge support pillars at x=664 and x=896
    for px in (664, 896):
        b_box(px, 38, 22, 76, S1, S0)
        b_rect(px + 3, 40, 4, 72, S2)
    # ARCADE striped awning & glowing shop window (x=712..814)
    b_box(714, 54, 92, 13, S0, S0)
    b_rect(716, 56, 88, 9, S3)
    b_text(742, 58, "ARCADE", S0)
    for ax in range(714, 806, 8):
        b_box(ax, 67, 8, 9, S3 if ((ax // 8) & 1) else S1, S0)
    b_box(720, 76, 38, 28, S3, S0); b_rect(724, 80, 30, 10, S2)
    b_box(766, 76, 34, 38, S0, S0); b_rect(770, 80, 26, 34, S1)
    # Classic brick steps & alley doorway (x=830..878)
    b_box(834, 68, 38, 46, S0, S0); b_rect(838, 72, 30, 42, S1)
    for step in range(3):
        b_box(828 - step * 3, 102 + step * 4, 50 + step * 6, 4, S2, S0)

    # === ZONE 4 (960..1280): INDUSTRIAL WAREHOUSE & LOADING DOCK ===
    b_dither_sky(960, 1280)
    # Corrugated steel warehouse facade (y=34..114)
    b_box(960, 34, 320, 80, S1, S0)
    for wx in range(964, 1278, 6):
        b_rect(wx, 36, 2, 76, S2)
        b_rect(wx + 2, 36, 1, 76, S0)
    # Roof truss & overhead gantry rail
    b_rect(960, 30, 320, 6, S0); b_rect(960, 32, 320, 2, S3)
    # High industrial windows
    for wx in (984, 1036, 1184, 1236):
        b_box(wx, 44, 34, 14, S3, S0)
        b_rect(wx + 11, 45, 1, 12, S0); b_rect(wx + 22, 45, 1, 12, S0)
    # Large Loading Bay Shutter + DOCK 4 sign (x=1086..1168)
    b_box(1098, 44, 58, 12, S3, S0)
    b_text(1110, 48, "DOCK 4", S0)
    b_box(1088, 60, 78, 54, S2, S0)
    for sy in range(65, 112, 5):
        b_rect(1090, sy, 74, 1, S0)
        b_rect(1090, sy + 1, 74, 1, S3)
    # Stacked shipping containers on left & right of bay
    b_box(976, 78, 86, 36, S2, S0)
    for cx in range(984, 1056, 8):
        b_rect(cx, 82, 2, 28, S1); b_rect(cx + 2, 82, 1, 28, S0)
    b_box(1192, 82, 74, 32, S1, S0)
    b_rect(1196, 86, 66, 4, S3)

    # === ZONE 5 (1280..1600): SHADOW BOSS ARENA — TWIN IRON GATES ===
    b_dither_sky(1280, 1600)
    # Dramatic brick courtyard wall with battlements
    b_bricks(1280, 44, 320, 70, S2, S0)
    for mx in range(1280, 1600, 24):
        b_box(mx, 36, 14, 10, S2, S0)
    # Twin tall stone/brick gate pillars flanking the central wrought-iron Boss Gate (x=1368..1512)
    b_box(1352, 28, 22, 86, S2, S0); b_box(1348, 24, 30, 6, S3, S0)
    b_box(1506, 28, 22, 86, S2, S0); b_box(1502, 24, 30, 6, S3, S0)
    # Dark inner courtyard archway & spiked iron gate bars
    b_box(1374, 38, 132, 76, S0, S0)
    b_rect(1378, 42, 124, 70, S1)
    for gx in range(1382, 1502, 10):
        b_rect(gx, 42, 3, 72, S0)
        b_rect(gx + 1, 44, 1, 68, S3)
    b_rect(1374, 64, 132, 4, S0); b_rect(1374, 92, 132, 4, S0)
    # BOSS plaque above gate
    b_box(1414, 24, 52, 13, S3, S0)
    b_text(1429, 28, "BOSS", S0)

    # === UNIFIED 1600px CRISP GB SIDEWALK (y=114..128) & WIDE ASPHALT ROAD (y=128..172) ===
    b_rect(0, 114, 1600, 1, S0)
    b_rect(0, 115, 1600, 2, S3)
    b_rect(0, 117, 1600, 8, S2)
    b_rect(0, 125, 1600, 2, S1)
    b_rect(0, 127, 1600, 1, S0)
    for sx in range(0, 1600, 32):
        b_rect(sx, 115, 1, 12, S0)
    # Asphalt street
    b_rect(0, 128, 1600, 2, S0)
    b_rect(0, 130, 1600, 38, S1)
    b_rect(0, 168, 1600, 4, S0)
    # Yellow/bright GB road dashes (stop at Boss Arena crosswalk!)
    for dx in range(12, 1320, 64):
        b_rect(dx, 151, 28, 4, S3)
        b_rect(dx, 155, 28, 1, S0)
    # Boss Arena painted crosswalk & combat zone (x=1340..1540)
    for cy in range(134, 166, 6):
        b_rect(1346, cy, 20, 3, S3)
        b_rect(1514, cy, 20, 3, S3)
    # Manhole covers & road cracks for texture
    for mx in (196, 516, 840, 1140):
        b_box(mx, 141, 18, 6, S2, S0)
        b_rect(mx + 3, 143, 12, 2, S1)

    # Extract GBC character & prop sprites
    sprites = {}
    sprites["BILLY_IDLE"]     = extract_cell_rgba(billy_sh, 0, 0, target_h=38, max_w=42)
    sprites["BILLY_WALK"]     = extract_cell_rgba(billy_sh, 1, 0, target_h=38, max_w=42)
    sprites["BILLY_PUNCH"]    = extract_cell_rgba(billy_sh, 2, 0, target_h=38, max_w=50)
    sprites["BILLY_KICK"]     = extract_cell_rgba(billy_sh, 3, 0, target_h=38, max_w=52)
    sprites["BILLY_JUMPKICK"] = extract_cell_rgba(billy_sh, 0, 1, target_h=36, max_w=52)
    sprites["BILLY_BLITZ"]    = extract_cell_rgba(billy_sh, 1, 1, target_h=38, max_w=54)
    sprites["BILLY_UPPERCUT"] = extract_cell_rgba(billy_sh, 2, 1, target_h=44, max_w=42)
    sprites["BILLY_HURT"]     = extract_cell_rgba(billy_sh, 3, 1, target_h=38, max_w=44)

    sprites["WILLIAMS_IDLE"]  = extract_cell_rgba(enemy_sh, 0, 0, target_h=38, max_w=40)
    sprites["WILLIAMS_ATK"]   = extract_cell_rgba(enemy_sh, 0, 1, target_h=38, max_w=50)
    sprites["ROPER_IDLE"]     = extract_cell_rgba(enemy_sh, 1, 0, target_h=39, max_w=42)
    sprites["ROPER_ATK"]      = extract_cell_rgba(enemy_sh, 1, 1, target_h=39, max_w=52)
    sprites["LINDA_IDLE"]     = extract_cell_rgba(enemy_sh, 2, 0, target_h=36, max_w=38)
    sprites["LINDA_ATK"]      = extract_cell_rgba(enemy_sh, 2, 1, target_h=36, max_w=50)
    sprites["ABOBO_IDLE"]     = extract_cell_rgba(enemy_sh, 3, 0, target_h=48, max_w=52)
    sprites["ABOBO_ATK"]      = extract_cell_rgba(enemy_sh, 3, 1, target_h=50, max_w=52)
    sprites["BILLY_PORTRAIT"] = extract_cell_rgba(billy_sh, 0, 0, crop_head_portrait=True)

    # Real FULL-SIZE lying-flat knockdown / corpse sprites (keep 100% body length = standing height!)
    def make_down_sprite(im_rgba, thickness_scale=0.72):
        rot = im_rgba.transpose(Image.Transpose.ROTATE_90)
        rw, rh = rot.size
        nh = max(16, int(round(rh * thickness_scale)))
        return rot.resize((rw, nh), Image.Resampling.NEAREST)

    sprites["BILLY_DOWN"]     = make_down_sprite(sprites["BILLY_HURT"], 0.72)
    sprites["WILLIAMS_DOWN"]  = make_down_sprite(sprites["WILLIAMS_IDLE"], 0.75)
    sprites["ROPER_DOWN"]     = make_down_sprite(sprites["ROPER_IDLE"], 0.75)
    sprites["LINDA_DOWN"]     = make_down_sprite(sprites["LINDA_IDLE"], 0.75)
    sprites["ABOBO_DOWN"]     = make_down_sprite(sprites["ABOBO_IDLE"], 0.72)

    # Crisp GBC palette: 48 fixed + 48 dynamic GBC colors (padded to 256)
    samples = list(title_320.getdata()) + list(bg_1600.getdata())[::4]
    for _ in range(4):
        for im in sprites.values():
            samples.extend((r, g, b) for (r, g, b, a) in im.getdata() if a > 0)

    n = len(samples)
    side = int(math.ceil(math.sqrt(n)))
    if len(samples) < side * side:
        samples.extend([(12, 12, 20)] * (side * side - len(samples)))
    sample_im = Image.new("RGB", (side, side))
    sample_im.putdata(samples)
    q_im = sample_im.quantize(colors=48, method=Image.Quantize.MEDIANCUT)
    q_pal = q_im.getpalette()[:48 * 3]
    dyn_pal = [(q_pal[i * 3], q_pal[i * 3 + 1], q_pal[i * 3 + 2]) for i in range(48)]

    full_pal = FIXED_PAL + dyn_pal + [(12, 12, 20)] * (256 - len(FIXED_PAL) - len(dyn_pal))
    assert len(full_pal) == 256

    pal_im = Image.new("P", (1, 1))
    flat_pal = []
    for i, (r, g, b) in enumerate(full_pal):
        if i == 0:
            flat_pal.extend([255, 0, 255])
        elif i >= len(FIXED_PAL) + len(dyn_pal):
            flat_pal.extend([255, 0, 255])
        else:
            flat_pal.extend([r, g, b])
    pal_im.putpalette(flat_pal)

    def quant_rgb(im_rgb):
        q = im_rgb.quantize(palette=pal_im, dither=Image.Dither.NONE)
        return [1 if v == 0 else v for v in q.getdata()]

    def quant_rgba(im_rgba):
        qdata = quant_rgb(im_rgba.convert("RGB"))
        adata = [a for (_, _, _, a) in im_rgba.getdata()]
        return [0 if a == 0 else v for v, a in zip(qdata, adata)]

    title_idx = quant_rgb(title_320)
    bg_idx = quant_rgb(bg_1600)
    spr_idx = {name: (im.size[0], im.size[1], quant_rgba(im)) for name, im in sprites.items()}
    # Append our 1:1 hand-crafted GBC sprites (exact fixed palette indices!)
    for name, tup in HAND_SPRITES.items():
        spr_idx[name] = tup

    # Emit src/assets_data.h and src/assets_data.c
    spr_names = list(spr_idx.keys())
    with open(OUT_H, "w") as f:
        f.write("#ifndef DDRAGE_ASSETS_DATA_H\n#define DDRAGE_ASSETS_DATA_H\n\n")
        f.write("#include <stdint.h>\n\n")
        f.write("#define BG_STAGE1_W 1600\n#define BG_STAGE1_H 172\n\n")
        f.write("typedef enum {\n")
        for i, name in enumerate(spr_names):
            f.write(f"    SPR_{name} = {i},\n")
        f.write(f"    SPR_COUNT = {len(spr_names)}\n")
        f.write("} SpriteId;\n\n")
        f.write("typedef struct {\n    int w;\n    int h;\n    const uint8_t *px;\n} SpriteDef;\n\n")
        f.write("extern const uint8_t ASSET_PAL_RGB[256][3];\n")
        f.write("extern const uint8_t ASSET_TITLE_PX[320 * 200];\n")
        f.write("extern const uint8_t ASSET_BG_STAGE1_PX[BG_STAGE1_W * BG_STAGE1_H];\n")
        f.write("extern const SpriteDef ASSET_SPRITES[SPR_COUNT];\n\n")
        f.write("#endif /* DDRAGE_ASSETS_DATA_H */\n")

    def write_bytes(f, vals):
        for i in range(0, len(vals), 24):
            f.write("    " + ",".join(str(v) for v in vals[i:i + 24]) + ",\n")

    with open(OUT_C, "w") as f:
        f.write('#include "assets_data.h"\n\n')
        f.write("const uint8_t ASSET_PAL_RGB[256][3] = {\n")
        for i, (r, g, b) in enumerate(full_pal):
            f.write(f"    {{{r:3d},{g:3d},{b:3d}}},")
            if (i + 1) % 4 == 0:
                f.write("\n")
        f.write("};\n\n")

        f.write("const uint8_t ASSET_TITLE_PX[320 * 200] = {\n")
        write_bytes(f, title_idx)
        f.write("};\n\n")

        f.write("const uint8_t ASSET_BG_STAGE1_PX[BG_STAGE1_W * BG_STAGE1_H] = {\n")
        write_bytes(f, bg_idx)
        f.write("};\n\n")

        for name in spr_names:
            sw, sh, data = spr_idx[name]
            f.write(f"static const uint8_t SPR_PX_{name}[{sw * sh}] = {{\n")
            write_bytes(f, data)
            f.write("};\n\n")

        f.write("const SpriteDef ASSET_SPRITES[SPR_COUNT] = {\n")
        for name in spr_names:
            sw, sh, _ = spr_idx[name]
            f.write(f"    {{ {sw}, {sh}, SPR_PX_{name} }},\n")
        f.write("};\n")

    print(f"Packed {len(spr_names)} GB sprites + title (320x200) + 5-zone stage map (1600x172)!")

if __name__ == "__main__":
    main()
