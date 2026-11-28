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

echo ""
echo "Build complete (v${VERSION}):"
ls -lh "${SCRIPT_DIR}/release/"
