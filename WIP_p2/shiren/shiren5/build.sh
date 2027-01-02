#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
VERSION="$(tr -d '[:space:]' < "$SCRIPT_DIR/VERSION")"
SRC_ROM="$SCRIPT_DIR/shiren5.nds"
OUT_ROM="$SCRIPT_DIR/release/shiren5_mod${VERSION}.nds"

if [[ ! -f "$SRC_ROM" ]]; then
    echo "Error: Source ROM not found at $SRC_ROM" >&2
    exit 1
fi

rm -rf "$SCRIPT_DIR/release"
mkdir -p "$SCRIPT_DIR/release"

python3 "$SCRIPT_DIR/patch_shiren5.py" "$SRC_ROM" "$OUT_ROM"

# Pack portable melonDS bundle into release/ (preferred emulator zip output per AGENTS.md)
REF_ZIP=""
for cand in "$SCRIPT_DIR"/Shiren5p*.zip; do
    if [[ -f "$cand" ]]; then
        REF_ZIP="$cand"
        break
    fi
done

if [[ -n "$REF_ZIP" && -f "$OUT_ROM" ]]; then
    OUT_ZIP="$SCRIPT_DIR/release/Shiren5p${VERSION}.zip"
    echo ""
    echo "Packing portable melonDS bundle ${OUT_ZIP} from template ${REF_ZIP}..."
    python3 - "$REF_ZIP" "$OUT_ROM" "$OUT_ZIP" "$VERSION" <<'PY'
import re, sys, zipfile

ref_zip, rom_file, out_zip, ver = sys.argv[1:5]
new_root = f"Shiren5p{ver}"
new_rom_name = f"shiren5_mod{ver}.nds"

def clone_info(item, name):
    zi = zipfile.ZipInfo(name, date_time=item.date_time)
    zi.compress_type = item.compress_type
    zi.create_system = item.create_system
    zi.create_version = item.create_version
    zi.extract_version = item.extract_version
    zi.external_attr = item.external_attr
    zi.internal_attr = item.internal_attr
    zi.extra = item.extra
    zi.comment = item.comment
    zi.flag_bits = item.flag_bits & ~0x08
    return zi

with zipfile.ZipFile(ref_zip, "r") as zin, zipfile.ZipFile(out_zip, "w") as zout:
    zout.comment = zin.comment
    old_root = zin.infolist()[0].filename.split("/", 1)[0]
    wrote_rom = False
    for item in zin.infolist():
        fn = item.filename
        rel = fn[len(old_root):] if fn.startswith(old_root) else "/" + fn
        new_fn = new_root + rel
        if rel.startswith("/roms/") and rel.endswith(".nds"):
            if not wrote_rom:
                zi = clone_info(item, f"{new_root}/roms/{new_rom_name}")
                with open(rom_file, "rb") as rf:
                    zout.writestr(zi, rf.read(), compress_type=zipfile.ZIP_DEFLATED)
                wrote_rom = True
            continue
        data = zin.read(fn)
        if rel == "/emu/melonDS.toml":
            txt = data.decode("utf-8", errors="surrogateescape")
            txt = re.sub(r"shiren5_mod[0-9.]+\.nds", new_rom_name, txt, count=1)
            data = txt.encode("utf-8", errors="surrogateescape")
        zi = clone_info(item, new_fn)
        zout.writestr(zi, data, compress_type=zi.compress_type)
    assert wrote_rom, "Template zip did not contain /roms/*.nds entry"
PY
    unzip -tq "$OUT_ZIP"
    rm -f "$OUT_ROM"
    echo ""
    echo "Build complete (v${VERSION}):"
    ls -lh "$SCRIPT_DIR/release/"
fi
