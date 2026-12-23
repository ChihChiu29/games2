#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
VERSION="$(tr -d '[:space:]' < "${SCRIPT_DIR}/VERSION")"
PYTHON="${PYTHON:-/home/chih/Workspace/venv/bin/python3}"
BASE_XCI="${1:-${SCRIPT_DIR}/Shiren5Plus_Switch.xci}"
UPD_NSP="${2:-${SCRIPT_DIR}/Shiren5Plus_Update_1.0.4.nsp}"
KEYS="${3:-/home/chih/.local/share/eden/keys/prod.keys}"
OUT_XCI="${SCRIPT_DIR}/release/shiren5_switch_v1.0.4_mod${VERSION}.xci"

if [[ ! -f "${BASE_XCI}" ]] || [[ ! -f "${UPD_NSP}" ]]; then
    echo "ERROR: Missing source files (${BASE_XCI} or ${UPD_NSP})" >&2
    exit 1
fi

rm -rf "${SCRIPT_DIR}/release"
mkdir -p "${SCRIPT_DIR}/release"

"${PYTHON}" "${SCRIPT_DIR}/patch_shiren5_switch.py" \
    "${BASE_XCI}" \
    "${OUT_XCI}" \
    --update-nsp "${UPD_NSP}" \
    --keys "${KEYS}"

# Pack portable Eden bundle into release/ (preferred emulator zip output per AGENTS.md)
REF_ZIP=""
for cand in "${SCRIPT_DIR}"/Shiren5E*.zip; do
    if [[ -f "$cand" ]]; then
        REF_ZIP="$cand"
        break
    fi
done

if [[ -n "$REF_ZIP" && -f "${OUT_XCI}" ]]; then
    OUT_ZIP="${SCRIPT_DIR}/release/Shiren5E${VERSION}.zip"
    echo ""
    echo "Packing portable Eden bundle ${OUT_ZIP} from template ${REF_ZIP}..."
    "${PYTHON}" - "$REF_ZIP" "${OUT_XCI}" "$OUT_ZIP" "$VERSION" <<'PY'
import re, sys, zipfile

ref_zip, xci_file, out_zip, ver = sys.argv[1:5]
new_root = f"Shiren5E{ver}"
new_xci_name = f"shiren5_switch_v1.0.4_mod{ver}.xci"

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
    wrote_xci = False
    for item in zin.infolist():
        fn = item.filename
        rel = fn[len(old_root):] if fn.startswith(old_root) else "/" + fn
        new_fn = new_root + rel
        if rel.startswith("/game/") and rel.endswith(".xci"):
            if not wrote_xci:
                zi = clone_info(item, f"{new_root}/game/{new_xci_name}")
                zi.compress_type = zipfile.ZIP_STORED
                with open(xci_file, "rb") as xf:
                    zout.writestr(zi, xf.read(), compress_type=zipfile.ZIP_STORED)
                wrote_xci = True
            continue
        data = zin.read(fn)
        if rel == "/eden/user/config/qt-config.ini":
            txt = data.decode("utf-8", errors="surrogateescape")
            txt = txt.replace(old_root, new_root)
            txt = re.sub(r"shiren5_switch_v1\.0\.4_mod[0-9.]+\.xci", new_xci_name, txt, count=1)
            data = txt.encode("utf-8", errors="surrogateescape")
        zi = clone_info(item, new_fn)
        zout.writestr(zi, data, compress_type=zi.compress_type)
    assert wrote_xci, "Template zip did not contain /game/*.xci entry"
PY
    unzip -tq "${OUT_ZIP}"
    rm -f "${OUT_XCI}"
fi

echo ""
echo "Build complete (v${VERSION}):"
ls -lh "${SCRIPT_DIR}/release/"
