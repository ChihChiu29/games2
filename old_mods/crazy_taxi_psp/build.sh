#!/usr/bin/env bash
# build.sh - Build Crazy Taxi: Fare Wars (PSP) Randomizer Mod ISO
#
# Injects the same-size patched CT1.PRX in-place into a copy of original/crazy_taxi.iso
# (preserving 100% of original UMD sector layout, LBAs, and directory records).
#
# Requires: original/crazy_taxi.iso, 7z, python3 (+ capstone)

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
VERSION="${1:-$(tr -d '[:space:]' < "${SCRIPT_DIR}/VERSION")}"
ORIG_ISO="${SCRIPT_DIR}/original/crazy_taxi.iso"
WORK_DIR="${SCRIPT_DIR}/work"
REL_DIR="${SCRIPT_DIR}/release"
OUT_ISO="${REL_DIR}/crazy_taxi_mod${VERSION}.iso"

if [ ! -f "${ORIG_ISO}" ]; then
    echo "Error: Missing ${ORIG_ISO}" >&2
    exit 1
fi

mkdir -p "${WORK_DIR}" "${REL_DIR}"

echo "=== [1/3] Extracting CT1.PRX from original ISO ==="
7z e -y -o"${WORK_DIR}" "${ORIG_ISO}" PSP_GAME/USRDIR/DATA/CT1.PRX >/dev/null

echo "=== [2/3] Patching CT1.PRX ==="
python3 "${SCRIPT_DIR}/tools/patch_crazy_taxi.py" "${WORK_DIR}"

echo "=== [3/3] Injecting patched CT1.PRX in-place into ${OUT_ISO} ==="
rm -f "${REL_DIR}"/crazy_taxi_mod*.iso
cp "${ORIG_ISO}" "${OUT_ISO}"
python3 - "${WORK_DIR}/CT1.PRX" "${WORK_DIR}/CT1_mod.PRX" "${OUT_ISO}" << 'EOF'
import sys
orig_prx = open(sys.argv[1], "rb").read()
mod_prx = open(sys.argv[2], "rb").read()
assert len(orig_prx) == len(mod_prx), "CT1.PRX size mismatch!"
with open(sys.argv[3], "r+b") as f:
    iso_data = f.read()
    pos = iso_data.find(orig_prx)
    assert pos != -1 and pos % 2048 == 0, f"CT1.PRX not found at sector boundary: {pos}"
    assert iso_data.find(orig_prx, pos + 1) == -1, "Multiple CT1.PRX matches in ISO!"
    f.seek(pos)
    f.write(mod_prx)
print(f"  [OK] Patched CT1.PRX in-place at ISO offset {pos:#x} (sector {pos // 2048})")
EOF

echo "=== [VERIFY] Reading back patched CT1.PRX from final ISO ==="
rm -rf "${WORK_DIR}/verify"
7z e -y -o"${WORK_DIR}/verify" "${OUT_ISO}" PSP_GAME/USRDIR/DATA/CT1.PRX >/dev/null
cmp -s "${WORK_DIR}/CT1_mod.PRX" "${WORK_DIR}/verify/CT1.PRX"
rm -rf "${WORK_DIR}/verify"

echo "==> Build & verification complete!"
echo "    Output ISO: ${OUT_ISO} ($(du -h "${OUT_ISO}" | cut -f1))"
