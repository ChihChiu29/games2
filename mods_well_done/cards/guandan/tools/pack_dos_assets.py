#!/usr/bin/env python3
"""
Pack Guandan art assets and pre-baked Latin+CJK bitmap fonts into a single
8.3-compatible DOS archive (ASSETS.PAK) for DJGPP / DOSBox Pure builds.

Format of ASSETS.PAK:
  [0..7]   char[8]  magic = b"GDPAK001"
  [8..11]  uint32   entry_count
  entries[entry_count]:
    char[48]  name (NUL-padded, e.g. "art/bg_title.gimg" or "fonts/dos_font.bin")
    uint32    offset (from start of file)
    uint32    size   (bytes)

Format of GRAW image entry (pre-decoded, DOS-scaled RGBA8888):
  [0..3]   char[4]  magic = b"GRAW"
  [4..5]   uint16   width
  [6..7]   uint16   height
  [8..]    uint8[w * h * 4]  RGBA8888 (little-endian ABGR8888)

Format of fonts/dos_font.bin:
  [0..7]   char[8]  magic = b"GDFNT001"
  [8..11]  uint32   size_count
  [12..15] uint32   glyph_count
  sizes[size_count]: uint16 pixelSize (sorted ascending)
  glyphs[glyph_count]:
    uint32 codepoint
    uint16 pixelSize
    uint16 w
    uint16 h
    int16  bearingX
    int16  bearingY
    int16  advance
    uint32 dataOffset (offset into alpha bitmap blob after glyph table)
  alpha_blob: uint8[] (8-bit alpha coverage per glyph, w*h bytes each)
"""

import glob
import os
import struct
import sys
import zlib
from PIL import Image, ImageFont

# Canonical physical pixel sizes baked into dos_font.bin for locked 800x600 SVGA:
# 10..16 px cover crisp 1:1 card ranks/suits/badges; 19..32 px cover bold 2x-2.5x explanatory/HUD text.
CANONICAL_SIZES = [10, 12, 14, 16, 19, 21, 22, 25, 28, 30, 32]
LARGE_ONLY_SUITS = set(range(32, 127)) | {ord(c) for c in "♠♥♣♦★☆王大小配主"}

# Crisp retro SVGA glyph alpha contrast LUT (removes soft grey AA blur while preserving clean diagonals)
ALPHA_CRISP_LUT = bytes(
    0 if a < 56 else (255 if a >= 168 else (a - 56) * 255 // (168 - 56))
    for a in range(256)
)

# 4x4 Bayer ordered dithering matrix for smooth retro 16bpp RGB565 backgrounds (eliminates gradient banding)
BAYER4 = (
    ( 0,  8,  2, 10),
    (12,  4, 14,  6),
    ( 3, 11,  1,  9),
    (15,  7, 13,  5),
)


def collect_codepoints(src_dir: str) -> list[int]:
    cps = set(range(32, 127))
    # Ensure card suits & common symbols are always included
    for ch in "♠♥♣♦★☆·•—–…×÷±✓✗←→↑↓▲▼◆●○■□":
        cps.add(ord(ch))
    for pattern in ("*.cpp", "*.h"):
        for path in glob.glob(os.path.join(src_dir, pattern)):
            with open(path, "r", encoding="utf-8", errors="ignore") as f:
                for ch in f.read():
                    o = ord(ch)
                    if o >= 128:
                        cps.add(o)
    return sorted(cps)


def decode_gimg(path: str) -> Image.Image:
    with open(path, "rb") as f:
        data = f.read()
    if len(data) < 8 or data[:4] != b"GIMG":
        raise ValueError(f"Invalid GIMG file: {path}")
    w, h = struct.unpack("<HH", data[4:8])
    rgba = zlib.decompress(data[8:])
    if len(rgba) != w * h * 4:
        raise ValueError(f"GIMG size mismatch in {path}: {len(rgba)} != {w*h*4}")
    return Image.frombytes("RGBA", (w, h), rgba)


def encode_graw(img: Image.Image) -> bytes:
    rgba = img.convert("RGBA")
    w, h = rgba.size
    return b"GRAW" + struct.pack("<HH", w, h) + rgba.tobytes()


def encode_g565(img: Image.Image) -> bytes:
    rgb = img.convert("RGB")
    w, h = rgb.size
    raw = rgb.tobytes()
    out = bytearray(8 + w * h * 2)
    out[0:4] = b"G565"
    struct.pack_into("<HH", out, 4, w, h)
    pos = 8
    idx = 0
    for y in range(h):
        brow = BAYER4[y & 3]
        for x in range(w):
            d = brow[x & 3] - 7
            r = raw[idx] + (d >> 1)
            g = raw[idx + 1] + (d >> 2)
            b = raw[idx + 2] + (d >> 1)
            if r < 0: r = 0
            elif r > 255: r = 255
            if g < 0: g = 0
            elif g > 255: g = 255
            if b < 0: b = 0
            elif b > 255: b = 255
            p = ((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3)
            out[pos] = p & 0xFF
            out[pos + 1] = (p >> 8) & 0xFF
            pos += 2
            idx += 3
    return bytes(out)


def build_font_pack(latin_ttf: str, cjk_ttf: str, codepoints: list[int]) -> bytes:
    # Check cmap directly using fontTools if available, else fall back to simple range heuristic
    latin_cmap = set()
    cjk_cmap = set()
    try:
        from fontTools.ttLib import TTFont
        if os.path.exists(latin_ttf):
            tt = TTFont(latin_ttf, lazy=True)
            for table in tt["cmap"].tables:
                if table.isUnicode():
                    latin_cmap.update(table.cmap.keys())
            tt.close()
        if os.path.exists(cjk_ttf):
            tt = TTFont(cjk_ttf, lazy=True)
            for table in tt["cmap"].tables:
                if table.isUnicode():
                    cjk_cmap.update(table.cmap.keys())
            tt.close()
    except Exception:
        # Fallback: ASCII + card suits + basic symbols in DejaVuSans-Bold, CJK in DroidSansFallback
        for cp in codepoints:
            if cp < 0x2E80:
                latin_cmap.add(cp)
            else:
                cjk_cmap.add(cp)

    latin_fonts = {sz: ImageFont.truetype(latin_ttf, sz) for sz in CANONICAL_SIZES} if os.path.exists(latin_ttf) else {}
    cjk_fonts = {sz: ImageFont.truetype(cjk_ttf, sz) for sz in CANONICAL_SIZES} if os.path.exists(cjk_ttf) else {}

    records = []
    blob = bytearray()

    for sz in CANONICAL_SIZES:
        f_lat = latin_fonts.get(sz)
        f_cjk = cjk_fonts.get(sz)
        for cp in codepoints:
            if sz >= 38 and cp not in LARGE_ONLY_SUITS:
                continue
            ch = chr(cp)
            if f_lat and cp in latin_cmap:
                font = f_lat
            elif f_cjk and (cp in cjk_cmap or not f_lat):
                font = f_cjk
            else:
                font = f_lat or f_cjk

            # Render glyph bitmap anchored at baseline (anchor="ls")
            try:
                mask, offset = font.getmask2(ch, mode="L", anchor="ls")
                w, h = mask.size
                bearing_x = int(offset[0])
                bearing_y = -int(offset[1])
                adv = int(round(font.getlength(ch)))
                if w > 0 and h > 0:
                    data_off = len(blob)
                    blob.extend(ALPHA_CRISP_LUT[b] for b in bytes(mask))
                else:
                    w = h = 0
                    data_off = 0
            except Exception:
                w = h = bearing_x = bearing_y = 0
                adv = sz // 2
                data_off = 0

            records.append((cp, sz, w, h, bearing_x, bearing_y, adv, data_off))

    # Serialize GDFNT001
    out = bytearray()
    out.extend(b"GDFNT001")
    out.extend(struct.pack("<II", len(CANONICAL_SIZES), len(records)))
    for sz in CANONICAL_SIZES:
        out.extend(struct.pack("<H", sz))
    for cp, sz, w, h, bx, by, adv, off in records:
        out.extend(struct.pack("<IHHHhhhI", cp, sz, w, h, bx, by, adv, off))
    out.extend(blob)
    return bytes(out)


def main() -> int:
    if len(sys.argv) < 3:
        print(f"Usage: {sys.argv[0]} <guandan_root> <out_pak_path>", file=sys.stderr)
        return 1

    root = os.path.abspath(sys.argv[1])
    out_pak = os.path.abspath(sys.argv[2])
    src_dir = os.path.join(root, "src")
    art_dir = os.path.join(root, "assets", "art", "vintage")
    fonts_dir = os.path.join(root, "assets", "fonts")

    entries: list[tuple[str, bytes]] = []

    # 1. Pack pre-decoded, 800x600-native vintage art textures (exact 0.625x = 800/1280 ratio)
    # Backgrounds use Bayer-dithered RGB565 (G565) at 800x450 for crisp retro SVGA visuals and low RAM.
    for path in sorted(glob.glob(os.path.join(art_dir, "*.gimg"))):
        name = os.path.basename(path)
        im = decode_gimg(path)
        w, h = im.size
        if name in ("bg_table.gimg", "bg_title.gimg"):
            # Pre-compose 4:3 aspect-cover tabletops at exact 800x600 physical pixels (1:1 memcpy blit)
            # and extend the top wooden rail to the same 118 logical px on both title & table screens
            # so enlarged DOS top-right coins sit identically inside the wood with zero shift.
            s = max(1280.0 / w, 960.0 / h)
            dw, dh = int(round(w * s)), int(round(h * s))
            cover = im.resize((dw, dh), Image.LANCZOS)
            left = (dw - 1280) // 2
            top = (dh - 960) // 2
            cover = cover.crop((left, top, left + 1280, top + 960))
            top_cut, bot_cut = (95, 865) if name == "bg_table.gimg" else (87, 876)
            comp = Image.new("RGBA", (1280, 960))
            comp.paste(cover.crop((0, 0, 1280, top_cut)).resize((1280, 118), Image.LANCZOS), (0, 0))
            comp.paste(cover.crop((0, top_cut, 1280, bot_cut)).resize((1280, bot_cut - 118), Image.LANCZOS), (0, 118))
            comp.paste(cover.crop((0, bot_cut, 1280, 960)), (0, bot_cut))
            im = comp.resize((800, 600), Image.LANCZOS)
            raw = encode_g565(im)
        else:
            if w >= 256 or h >= 256:
                nw, nh = max(1, int(round(w * 0.625))), max(1, int(round(h * 0.625)))
            else:
                nw, nh = max(1, int(round(w * 0.65))), max(1, int(round(h * 0.65)))
            if (nw, nh) != (w, h):
                im = im.resize((nw, nh), Image.LANCZOS)
            raw = encode_graw(im)
        entries.append((f"art/{name}", raw))

    # 2. Pack pre-baked Latin + CJK bitmap font
    cps = collect_codepoints(src_dir)
    font_bin = build_font_pack(
        os.path.join(fonts_dir, "DejaVuSans-Bold.ttf"),
        os.path.join(fonts_dir, "DroidSansFallbackFull.ttf"),
        cps,
    )
    entries.append(("fonts/dos_font.bin", font_bin))

    # 3. Write ASSETS.PAK
    os.makedirs(os.path.dirname(out_pak), exist_ok=True)
    header_size = 12 + len(entries) * 56
    cur_off = header_size
    table = bytearray()
    payload = bytearray()
    for name, data in entries:
        bname = name.encode("ascii")
        if len(bname) >= 48:
            raise ValueError(f"PAK entry name too long: {name}")
        table.extend(bname.ljust(48, b"\x00"))
        table.extend(struct.pack("<II", cur_off, len(data)))
        payload.extend(data)
        cur_off += len(data)

    with open(out_pak, "wb") as f:
        f.write(b"GDPAK001")
        f.write(struct.pack("<I", len(entries)))
        f.write(table)
        f.write(payload)

    art_bytes = sum(len(d) for n, d in entries if n.startswith("art/"))
    print(f"Packed {len(entries)} entries -> {out_pak} ({cur_off / 1024:.1f} KB total; "
          f"art={art_bytes / 1024:.1f} KB, font={len(font_bin) / 1024:.1f} KB, "
          f"codepoints={len(cps)}, sizes={len(CANONICAL_SIZES)})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
