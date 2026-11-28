#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
VERSION="$(tr -d '[:space:]' < "${SCRIPT_DIR}/VERSION")"
PYTHON="${PYTHON:-/home/chih/Workspace/venv/bin/python3}"
INPUT_XCI="${1:-${SCRIPT_DIR}/Shiren5Plus_Switch.xci}"
KEYS="${2:-/home/chih/.local/share/eden/keys/prod.keys}"
OUT_NSP="${SCRIPT_DIR}/release/shiren5_switch_mod${VERSION}.nsp"

if [[ ! -f "${INPUT_XCI}" ]]; then
    echo "ERROR: Source XCI not found at: ${INPUT_XCI}" >&2
    exit 1
fi

rm -rf "${SCRIPT_DIR}/release"
mkdir -p "${SCRIPT_DIR}/release"

"${PYTHON}" "${SCRIPT_DIR}/patch_shiren5_switch.py" \
    "${INPUT_XCI}" \
    "${OUT_NSP}" \
    --keys "${KEYS}"

echo ""
echo "Build complete (v${VERSION}):"
ls -lh "${OUT_NSP}"
