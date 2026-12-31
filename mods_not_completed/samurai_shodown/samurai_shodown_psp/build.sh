#!/usr/bin/env bash
# build.sh - Build Samurai Shodown Anthology (PSP) Mod ISO
#
# Requires: original/samurai_shodown.iso, 7z, mkisofs, python3 (+ capstone)

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
VERSION="${1:-$(tr -d '[:space:]' < "${SCRIPT_DIR}/VERSION")}"
ORIG_ISO="${SCRIPT_DIR}/original/samurai_shodown.iso"
WORK_DIR="${SCRIPT_DIR}/work"
ISO_ROOT="${WORK_DIR}/iso_root"
REL_DIR="${SCRIPT_DIR}/release"
OUT_ISO="${REL_DIR}/samurai_shodown_mod${VERSION}.iso"

if [ ! -f "${ORIG_ISO}" ]; then
    echo "Error: Missing ${ORIG_ISO}" >&2
    exit 1
fi

mkdir -p "${WORK_DIR}" "${REL_DIR}"

echo "=== [1/4] Extracting BOOT.BIN, COMMON.POD & SHOROM.POD from original ISO ==="
7z e -y -o"${WORK_DIR}" "${ORIG_ISO}" PSP_GAME/SYSDIR/BOOT.BIN PSP_GAME/USRDIR/COMMON.POD PSP_GAME/USRDIR/SHOROM.POD >/dev/null

echo "=== [2/4] Patching BOOT.BIN, COMMON.POD & SamSho II (SHOROM.POD) ==="
python3 "${SCRIPT_DIR}/tools/patch_samsho.py" "${WORK_DIR}"

echo "=== [3/4] Unpacking ISO & injecting patched EBOOT.BIN, COMMON.POD & SHOROM.POD ==="
rm -rf "${ISO_ROOT}"
mkdir -p "${ISO_ROOT}"
7z x -y -o"${ISO_ROOT}" "${ORIG_ISO}" >/dev/null
cp -f "${WORK_DIR}/EBOOT_mod.BIN" "${ISO_ROOT}/PSP_GAME/SYSDIR/EBOOT.BIN"
cp -f "${WORK_DIR}/EBOOT_mod.BIN" "${ISO_ROOT}/PSP_GAME/SYSDIR/BOOT.BIN"
cp -f "${WORK_DIR}/COMMON_mod.POD" "${ISO_ROOT}/PSP_GAME/USRDIR/COMMON.POD"
cp -f "${WORK_DIR}/SHOROM_mod.POD" "${ISO_ROOT}/PSP_GAME/USRDIR/SHOROM.POD"

echo "=== [4/4] Building ${OUT_ISO} ==="
rm -f "${REL_DIR}"/samurai_shodown_mod*.iso
mkisofs -quiet -iso-level 4 -xa \
    -A "PSP GAME" -V "SS_ANTHOLOGY" -sysid "PSP GAME" \
    -o "${OUT_ISO}" "${ISO_ROOT}"

rm -rf "${ISO_ROOT}"

echo "=== [VERIFY] Reading back patched EBOOT.BIN, COMMON.POD & SHOROM.POD from final ISO ==="
7z e -y -o"${WORK_DIR}/verify" "${OUT_ISO}" PSP_GAME/SYSDIR/EBOOT.BIN PSP_GAME/USRDIR/COMMON.POD PSP_GAME/USRDIR/SHOROM.POD >/dev/null
cmp -s "${WORK_DIR}/EBOOT_mod.BIN" "${WORK_DIR}/verify/EBOOT.BIN"
cmp -s "${WORK_DIR}/COMMON_mod.POD" "${WORK_DIR}/verify/COMMON.POD"
cmp -s "${WORK_DIR}/SHOROM_mod.POD" "${WORK_DIR}/verify/SHOROM.POD"
rm -rf "${WORK_DIR}/verify"

echo "==> Build & verification complete!"
echo "    Output ISO: ${OUT_ISO} ($(du -h "${OUT_ISO}" | cut -f1))"
