#!/usr/bin/env python3
"""
Pack Sanguosha art assets and pre-baked Latin+CJK bitmap fonts into a single
8.3-compatible DOS archive (ASSETS.PAK) for DJGPP / DOSBox Pure builds.
"""

import glob
import os
import struct
import sys
from PIL import Image, ImageFont

CANONICAL_SIZES = [11, 13, 15, 18, 22, 26, 32]

ALPHA_CRISP_LUT = bytes(
    0 if a < 56 else (255 if a >= 168 else (a - 56) * 255 // (168 - 56))
    for a in range(256)
)

BAYER4 = (
    ( 0,  8,  2, 10),
    (12,  4, 14,  6),
    ( 3, 11,  1,  9),
    (15,  7, 13,  5),
)


def collect_codepoints(src_dir: str) -> list[int]:
    cps = set(range(32, 127))
    for ch in "♠♥♣♦★☆·•—–…×÷±✓✗←→↑↓▲▼◆●○■□【】（）《》：，。！？、；「」『』":
        cps.add(ord(ch))
    for pattern in ("*.cpp", "*.h"):
        for path in glob.glob(os.path.join(src_dir, pattern)):
            with open(path, "r", encoding="utf-8", errors="ignore") as f:
                for ch in f.read():
                    o = ord(ch)
                    if o >= 128:
                        cps.add(o)
    return sorted(cps)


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


def encode_graw(img: Image.Image) -> bytes:
    rgba = img.convert("RGBA")
    w, h = rgba.size
    return b"GRAW" + struct.pack("<HH", w, h) + rgba.tobytes()


def read_ttf_cmap(ttf_path: str) -> set[int]:
    """Read supported Unicode codepoints directly from a TTF/OTF cmap table."""
    with open(ttf_path, "rb") as f:
        data = f.read()
    num_tables = struct.unpack_from(">H", data, 4)[0]
    cmap_off = None
    for i in range(num_tables):
        tag, _, off, _ = struct.unpack_from(">4sIII", data, 12 + i * 16)
        if tag == b"cmap":
            cmap_off = off
            break
    if cmap_off is None:
        return set()
    cps: set[int] = set()
    num_sub = struct.unpack_from(">H", data, cmap_off + 2)[0]
    for i in range(num_sub):
        _, _, sub_off = struct.unpack_from(">HHI", data, cmap_off + 4 + i * 8)
        off = cmap_off + sub_off
        fmt = struct.unpack_from(">H", data, off)[0]
        if fmt == 4:
            seg_count = struct.unpack_from(">H", data, off + 6)[0] // 2
            end_codes = struct.unpack_from(f">{seg_count}H", data, off + 14)
            start_codes = struct.unpack_from(f">{seg_count}H", data, off + 16 + 2 * seg_count)
            id_deltas = struct.unpack_from(f">{seg_count}h", data, off + 16 + 4 * seg_count)
            id_ro_off = off + 16 + 6 * seg_count
            id_ros = struct.unpack_from(f">{seg_count}H", data, id_ro_off)
            for s in range(seg_count):
                if start_codes[s] == 0xFFFF:
                    continue
                for cp in range(start_codes[s], end_codes[s] + 1):
                    if id_ros[s] == 0:
                        gid = (cp + id_deltas[s]) & 0xFFFF
                    else:
                        addr = id_ro_off + s * 2 + id_ros[s] + (cp - start_codes[s]) * 2
                        gid = struct.unpack_from(">H", data, addr)[0]
                        if gid != 0:
                            gid = (gid + id_deltas[s]) & 0xFFFF
                    if gid != 0:
                        cps.add(cp)
        elif fmt == 12:
            n_groups = struct.unpack_from(">I", data, off + 12)[0]
            for g in range(n_groups):
                sc, ec, sg = struct.unpack_from(">III", data, off + 16 + g * 12)
                for cp in range(sc, ec + 1):
                    if sg + (cp - sc) != 0:
                        cps.add(cp)
    return cps


def build_font_blob(latin_ttf: str, cjk_ttf: str, codepoints: list[int]) -> bytes:
    glyph_records = []
    alpha_blob = bytearray()
    lat_cmap = read_ttf_cmap(latin_ttf)
    cjk_cmap = read_ttf_cmap(cjk_ttf)

    missing_cps = [cp for cp in codepoints if cp not in lat_cmap and cp not in cjk_cmap]
    if missing_cps:
        print(f"  WARNING: {len(missing_cps)} codepoints missing in both TTFs (skipped): "
              f"{[hex(c) for c in missing_cps[:16]]}")

    for px in CANONICAL_SIZES:
        f_lat = ImageFont.truetype(latin_ttf, px)
        f_cjk = ImageFont.truetype(cjk_ttf, px)
        for cp in codepoints:
            # Prefer Latin/Symbol font whenever it has the glyph (matches Linux FreeType routing
            # so suits ♠♥♣♦, middle dot ·, em-dash —, arrows, etc. never render as .notdef boxes)
            if cp in lat_cmap:
                font = f_lat
            elif cp in cjk_cmap:
                font = f_cjk
            else:
                continue
            ch = chr(cp)
            try:
                bbox = font.getbbox(ch)
                adv = int(round(font.getlength(ch)))
            except Exception:
                continue
            if bbox is None:
                glyph_records.append((cp, px, 0, 0, 0, 0, adv, 0))
                continue
            x0, y0, x1, y1 = bbox
            w = max(0, x1 - x0)
            h = max(0, y1 - y0)
            if w == 0 or h == 0:
                glyph_records.append((cp, px, 0, 0, 0, 0, adv, 0))
                continue
            mask = font.getmask(ch, mode="L")
            mw, mh = mask.size
            if mw == 0 or mh == 0:
                glyph_records.append((cp, px, 0, 0, 0, 0, adv, 0))
                continue
            ascent, _ = font.getmetrics()
            bearing_x = x0
            bearing_y = ascent - y0
            raw = bytes(mask)
            crisp = bytes(ALPHA_CRISP_LUT[b] for b in raw)
            data_off = len(alpha_blob)
            alpha_blob.extend(crisp)
            glyph_records.append((cp, px, mw, mh, bearing_x, bearing_y, adv, data_off))

    out = bytearray()
    out.extend(b"GDFNT001")
    out.extend(struct.pack("<II", len(CANONICAL_SIZES), len(glyph_records)))
    for s in CANONICAL_SIZES:
        out.extend(struct.pack("<H", s))
    for rec in glyph_records:
        out.extend(struct.pack("<IHHHhhhI", *rec))
    out.extend(alpha_blob)
    return bytes(out)


def main():
    if len(sys.argv) < 3:
        print("Usage: pack_dos_assets.py <project_root> <out_pak>")
        sys.exit(1)

    root = sys.argv[1]
    out_pak = sys.argv[2]
    src_dir = os.path.join(root, "src")
    art_dir = os.path.join(root, "assets", "art")
    font_dir = os.path.join(root, "assets", "fonts")

    entries = []

    # Pack backgrounds (800x600 RGB565)
    for name in ("bg_title", "bg_table"):
        png_path = os.path.join(art_dir, f"{name}.png")
        if os.path.exists(png_path):
            img = Image.open(png_path).convert("RGB").resize((800, 600), Image.Resampling.LANCZOS)
            entries.append((f"art/{name}.gimg", encode_g565(img)))
            print(f"  packed art/{name}.gimg (800x600 RGB565)")

    # Pack 38 card illustrations (76x64 RGB565)
    cards_dir = os.path.join(art_dir, "cards")
    card_count = 0
    if os.path.isdir(cards_dir):
        for path in sorted(glob.glob(os.path.join(cards_dir, "c*.bmp"))):
            stem = os.path.splitext(os.path.basename(path))[0]
            img = Image.open(path).convert("RGB")
            entries.append((f"cards/{stem}.gimg", encode_g565(img)))
            card_count += 1
    print(f"  packed {card_count} card illustrations (RGB565)")

    # Pack 57 general portraits (64x64 RGB565)
    gens_dir = os.path.join(art_dir, "portraits")
    gen_count = 0
    if os.path.isdir(gens_dir):
        for path in sorted(glob.glob(os.path.join(gens_dir, "g*.bmp"))):
            stem = os.path.splitext(os.path.basename(path))[0]
            img = Image.open(path).convert("RGB")
            entries.append((f"gens/{stem}.gimg", encode_g565(img)))
            gen_count += 1
    print(f"  packed {gen_count} general portraits (RGB565)")

    # Pack UI emblems & card back (RGB565)
    ui_dir = os.path.join(art_dir, "ui")
    ui_count = 0
    if os.path.isdir(ui_dir):
        for path in sorted(glob.glob(os.path.join(ui_dir, "*.bmp"))):
            stem = os.path.splitext(os.path.basename(path))[0]
            img = Image.open(path).convert("RGB")
            entries.append((f"ui/{stem}.gimg", encode_g565(img)))
            ui_count += 1
    print(f"  packed {ui_count} UI emblems (RGB565)")

    # Pack fonts
    cps = collect_codepoints(src_dir)
    print(f"  baking {len(cps)} codepoints x {len(CANONICAL_SIZES)} sizes...")
    font_blob = build_font_blob(
        os.path.join(font_dir, "DejaVuSans-Bold.ttf"),
        os.path.join(font_dir, "DroidSansFallbackFull.ttf"),
        cps,
    )
    entries.append(("fonts/dos_font.bin", font_blob))
    print(f"  packed fonts/dos_font.bin ({len(font_blob):,} bytes)")

    header_size = 12 + len(entries) * 56
    data_offset = header_size
    toc = bytearray()
    toc.extend(b"GDPAK001")
    toc.extend(struct.pack("<I", len(entries)))
    for name, blob in entries:
        nb = name.encode("ascii")[:47]
        toc.extend(nb + b"\x00" * (48 - len(nb)))
        toc.extend(struct.pack("<II", data_offset, len(blob)))
        data_offset += len(blob)

    os.makedirs(os.path.dirname(out_pak), exist_ok=True)
    with open(out_pak, "wb") as f:
        f.write(toc)
        for _, blob in entries:
            f.write(blob)

    print(f"  wrote {out_pak} ({os.path.getsize(out_pak):,} bytes)")


if __name__ == "__main__":
    main()
