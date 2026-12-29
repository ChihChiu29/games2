#!/usr/bin/env python3
"""
Validate SOUL FIST animation JSON files against docs/pose_design.md & principles/redesign.md,
generate soulfist/data/anims_index.json, and optionally render side-by-side contact sheets
against the canonical 28x40 SPR_HERO_IDLE reference.

Usage:
  python3 soulfist/scripts/validate_anim.py soulfist/assets_src/anims/1h_slash_1.json
  python3 soulfist/scripts/validate_anim.py --all --gen-index
  python3 soulfist/scripts/validate_anim.py soulfist/assets_src/anims/1h_slash_1.json --render /tmp/check.png
"""
import argparse
import glob
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ANIMS_DIR = os.path.join(ROOT, "assets_src", "anims")
INDEX_OUT = os.path.join(ROOT, "data", "anims_index.json")

VALID_CHARS = set(".KDBLSsHWMPRrOGYT")
VALID_PHASES = {"PHASE_STARTUP", "PHASE_ACTIVE", "PHASE_LOCK", "PHASE_CANCEL"}
VALID_FAMILIES = {
    "FAM_UNARMED",
    "FAM_1H_BLADE",
    "FAM_2H_HEAVY",
    "FAM_POLEARM",
    "FAM_FLEXIBLE",
    "FAM_SHIELD",
    "FAM_UNIVERSAL",
}

# Canonical 28x40 SPR_HERO_IDLE reference for side-by-side contact sheets
HERO_IDLE_ROWS = [
    "...................K........",
    "..................KTK.......",
    "..........KKKKKKKKKTK.......",
    ".........KKKKKKKKKKKK.......",
    ".........KKKKKKKKKKK........",
    "....KK...KKKKKKKKKKK........",
    "...KTTK.KKTTTTTKKTKKK.......",
    "..KTTTKKKKKKKKKKKKK.........",
    "...KKKKKKPPKPPKMMKK.........",
    "...KKKTKKMMMPPKPPMK.........",
    "..KTKKK..KKPPPMPMPK.........",
    "...K.....KKMPPPPMPK.........",
    "......KKKKKMPPKKPMK....KK...",
    "....KKKTTKTMKMPPTKK..KKPMK..",
    "...KTPPKKTKKTKKKKTTKKTKTPTK.",
    "....KPPMKTKKKPMTKTKK.KPKTPK.",
    "....KPPMKKKTMKPTKTKKK.KKPPK.",
    "...KMPPMKTTTPPKTKKPPPKKKTTK.",
    "...KPPKKTTTTPKKTTKMPKKKKKK..",
    "...KMPPKTKTKKKTTTKMMPPKK....",
    "...KPPPKKTKKKKTTTKMMPMMTK...",
    "...KMPMMMKTTKTKTKKKTMMKK....",
    "....KMMKKKKKKKKKKK.KKK......",
    ".....KKKKKKKKKKKKTK.........",
    "......KKKTTKKKKTTK..........",
    ".....KKKKTTKTTKKKKKK........",
    "......KKKKKKKKKKKTTTK.......",
    ".....KTTTTKKKKKTTTTTK.......",
    ".....KTTTTTKKKKKTTTTK.......",
    ".....KTTTTTTK.KKKTTTTK......",
    "....KKTTTTKK...KKKTKKK......",
    "...KKKTTTKK.....KKKKKK......",
    "..KKKKKKKK.....KKKKKKK......",
    "..KKKKKKK......KKKKKKK......",
    "..KKKKKK.......KKKKKKK......",
    "..KKKKKK........KKKKK.......",
    "..KKKK..........KKKKKKK.....",
    ".KKKKKK.........KKKKKKKK....",
    ".KKKKKK.....................",
    "............................",
]

PALETTE_RGB = {
    ".": (0, 0, 0, 0),
    "K": (12, 10, 20, 255),
    "D": (26, 52, 104, 255),
    "B": (46, 100, 200, 255),
    "L": (106, 164, 240, 255),
    "S": (184, 107, 75, 255),
    "s": (242, 180, 130, 255),
    "H": (32, 26, 40, 255),
    "W": (72, 84, 104, 255),
    "M": (156, 176, 200, 255),
    "P": (248, 244, 232, 255),
    "R": (158, 28, 44, 255),
    "r": (232, 59, 59, 255),
    "O": (122, 72, 40, 255),
    "G": (240, 168, 48, 255),
    "Y": (255, 246, 168, 255),
    "T": (46, 100, 200, 255),
}


def load_char_palette(char_id):
    chars_path = os.path.join(ROOT, "data", "characters_index.json")
    if not char_id or not os.path.isfile(chars_path):
        return PALETTE_RGB
    try:
        with open(chars_path, "r", encoding="utf-8") as f:
            cdata = json.load(f)
        for ch in cdata.get("characters", []):
            if ch.get("id") == char_id and "palette16" in ch:
                out = {".": (0, 0, 0, 0)}
                for k, hx in ch["palette16"].items():
                    hx = hx.lstrip("#")
                    out[k] = (int(hx[0:2], 16), int(hx[2:4], 16), int(hx[4:6], 16), 255)
                return out
    except Exception:
        pass
    return PALETTE_RGB

PHASE_RGB = {
    "PHASE_STARTUP": (240, 200, 60, 255),
    "PHASE_ACTIVE":  (235, 70, 70, 255),
    "PHASE_LOCK":    (235, 135, 55, 255),
    "PHASE_CANCEL":  (95, 215, 120, 255),
}


def validate_anim_file(path):
    errors = []
    warnings = []
    try:
        with open(path, "r", encoding="utf-8") as f:
            data = json.load(f)
    except Exception as e:
        return None, [f"JSON parse error: {e}"], []

    req_top = ["anim_id", "family", "category", "hit_outcome", "poise_dmg", "base_dmg", "hitstop", "hitbox", "frames"]
    for k in req_top:
        if k not in data:
            errors.append(f"Missing top-level field '{k}'")
    if errors:
        return data, errors, warnings

    anim_id = data["anim_id"]
    expected_stem = os.path.splitext(os.path.basename(path))[0]
    if anim_id != expected_stem:
        errors.append(f"anim_id '{anim_id}' does not match filename '{expected_stem}'")

    if data["family"] not in VALID_FAMILIES:
        errors.append(f"Invalid family '{data['family']}'")

    frames = data["frames"]
    if not isinstance(frames, list) or len(frames) < 2:
        errors.append("frames must be a list with at least 2 frames")
        return data, errors, warnings

    has_active = False
    seen_sids = set()
    is_air = data["category"] == "Air"
    is_low = anim_id in ("uni_gale_slide", "uni_lotus_sweep", "1h_iai_flash")

    for idx, fr in enumerate(frames):
        prefix = f"frame[{idx}]"
        for k in ["sprite_id", "phase", "base_frames", "step_vx", "step_vz", "hyper_armor", "w", "h", "rows"]:
            if k not in fr:
                errors.append(f"{prefix}: missing '{k}'")
        if any(k not in fr for k in ["sprite_id", "phase", "w", "h", "rows"]):
            continue

        sid = fr["sprite_id"]
        if sid in seen_sids:
            errors.append(f"{prefix}: duplicate sprite_id '{sid}'")
        seen_sids.add(sid)

        phase = fr["phase"]
        if phase not in VALID_PHASES:
            errors.append(f"{prefix}: invalid phase '{phase}'")
        if phase == "PHASE_ACTIVE":
            has_active = True

        if not isinstance(fr["base_frames"], int) or fr["base_frames"] < 1 or fr["base_frames"] > 30:
            errors.append(f"{prefix}: base_frames must be int in 1..30")

        w, h = fr["w"], fr["h"]
        rows = fr["rows"]
        if h not in (40, 42, 44, 46, 48):
            errors.append(f"{prefix}: h={h} violates equal-size contract (must be 40/42/44/46/48)")
        if w < 24 or w > 72:
            errors.append(f"{prefix}: w={w} out of allowed 24..72 range")
        if "anchor_x" in fr:
            ax = fr["anchor_x"]
            if not isinstance(ax, int) or ax < 0 or ax >= w:
                errors.append(f"{prefix}: anchor_x={ax} must be int in 0..{w - 1}")
        if len(rows) != h:
            errors.append(f"{prefix}: len(rows)={len(rows)} != h={h}")
            continue

        min_y, max_y = h, -1
        min_x, max_x = w, -1
        bad_chars = set()
        for y, row in enumerate(rows):
            if len(row) != w:
                errors.append(f"{prefix}: row {y} length {len(row)} != w={w}")
                break
            for x, ch in enumerate(row):
                if ch not in VALID_CHARS:
                    bad_chars.add(ch)
                elif ch != ".":
                    if y < min_y: min_y = y
                    if y > max_y: max_y = y
                    if x < min_x: min_x = x
                    if x > max_x: max_x = x
        if bad_chars:
            errors.append(f"{prefix}: invalid chars {sorted(bad_chars)} (allowed: .KDBLSsHWMPRrOGYT)")

        if max_y < 0:
            errors.append(f"{prefix}: completely empty sprite!")
            continue

        ink_h = max_y - min_y + 1
        min_allowed_h = 16 if (is_air or is_low) else 26
        if ink_h < min_allowed_h:
            errors.append(f"{prefix}: ink height {ink_h}px < {min_allowed_h}px (character looks shrunk vs 40px SPR_HERO_IDLE!)")

        # Grounded poses must touch feet baseline (y = h - 4 .. h - 1)
        if not is_air and float(fr.get("step_vz", 0)) == 0.0:
            if max_y < h - 4:
                errors.append(f"{prefix}: grounded pose floats (max_y={max_y}, expected >= {h - 4} for h={h})")

    if not has_active and anim_id != "uni_spirit_sheathe":
        errors.append("Animation has no PHASE_ACTIVE frame")

    return data, errors, warnings


def render_contact_sheet(data, out_path, scale=4):
    from PIL import Image, ImageDraw

    frames = data["frames"]
    max_h = max(46, max(fr["h"] for fr in frames))
    pad = 6
    cells = [("IDLE REF", 28, 40, HERO_IDLE_ROWS, None)] + [
        (f"F{i} {fr['phase'][6:9]} {fr['base_frames']}f", fr["w"], fr["h"], fr["rows"], fr["phase"])
        for i, fr in enumerate(frames)
    ]
    total_w = sum(c[1] + pad for c in cells) + pad
    total_h = max_h + 14

    img = Image.new("RGBA", (total_w * scale, total_h * scale), (16, 24, 34, 255))
    draw = ImageDraw.Draw(img)

    cx = pad
    baseline_y = max_h + 2
    # Draw ground baseline
    draw.line([(0, baseline_y * scale), (total_w * scale, baseline_y * scale)], fill=(90, 140, 110, 255), width=2)

    pal = load_char_palette(data.get("character"))
    for label, w, h, rows, phase in cells:
        top_y = baseline_y - h
        # Phase bar at bottom
        if phase:
            draw.rectangle(
                [cx * scale, (baseline_y + 2) * scale, (cx + w) * scale, (baseline_y + 6) * scale],
                fill=PHASE_RGB[phase],
            )
        for y, row in enumerate(rows):
            for x, ch in enumerate(row):
                if ch != ".":
                    col = pal.get(ch, PALETTE_RGB.get(ch, (255, 0, 255, 255)))
                    px = (cx + x) * scale
                    py = (top_y + y) * scale
                    draw.rectangle([px, py, px + scale - 1, py + scale - 1], fill=col)
        cx += w + pad

    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    img.save(out_path)


def generate_index(valid_anims):
    os.makedirs(os.path.dirname(INDEX_OUT), exist_ok=True)
    entries = []
    for data in sorted(valid_anims, key=lambda d: (d["family"], d["anim_id"])):
        entries.append({
            "anim_id": data["anim_id"],
            "character": data.get("character", ""),
            "family": data["family"],
            "category": data["category"],
            "context": data.get("context", "AIR_ONLY" if data["category"] == "Air" else "GROUND"),
            "hit_outcome": data["hit_outcome"],
            "poise_dmg": data["poise_dmg"],
            "base_dmg": data["base_dmg"],
            "hitstop": data["hitstop"],
            "frame_count": len(data["frames"]),
            "total_frames": sum(fr["base_frames"] for fr in data["frames"]),
            "path": f"assets_src/anims/{data['anim_id']}.json",
        })
    payload = {
        "count": len(entries),
        "hero_idle_ref": {"w": 28, "h": 40, "rows": HERO_IDLE_ROWS},
        "anims": entries,
    }
    with open(INDEX_OUT, "w", encoding="utf-8") as f:
        json.dump(payload, f, indent=2)
    print(f"Wrote {INDEX_OUT} ({len(entries)} animations)")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("files", nargs="*", help="Animation JSON file(s) to validate")
    ap.add_argument("--all", action="store_true", help="Validate all files in soulfist/assets_src/anims/*.json")
    ap.add_argument("--gen-index", action="store_true", help="Write soulfist/data/anims_index.json")
    ap.add_argument("--render", default=None, help="Render side-by-side PNG contact sheet (single file)")
    args = ap.parse_args()

    paths = list(args.files)
    if args.all:
        paths = sorted(glob.glob(os.path.join(ANIMS_DIR, "*.json")))

    if not paths and args.gen_index:
        generate_index([])
        return 0

    if not paths:
        print("No animation files specified. Use --all or pass file path(s).")
        return 1

    failed = 0
    valid_anims = []
    for p in paths:
        data, errs, warns = validate_anim_file(p)
        if errs:
            failed += 1
            print(f"[FAIL] {p}")
            for e in errs:
                print(f"  - {e}")
        else:
            valid_anims.append(data)
            tot_f = sum(fr["base_frames"] for fr in data["frames"])
            print(f"[OK]   {data['anim_id']} ({data['family']}, {len(data['frames'])} keyframes, {tot_f}f @ 60fps)")
            if args.render and len(paths) == 1:
                render_contact_sheet(data, args.render)
                print(f"       Rendered contact sheet: {args.render}")

    if args.gen_index and failed == 0:
        generate_index(valid_anims)

    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
