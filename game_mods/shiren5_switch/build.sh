#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
VERSION="$(tr -d '[:space:]' < "${SCRIPT_DIR}/VERSION")"
PYTHON="${PYTHON:-/home/chih/Workspace/venv/bin/python3}"
MAIN_BIN="${1:-/home/chih/.gemini/antigravity-cli/brain/3f9b7779-6bf4-4641-80c9-b64910621dd8/scratch/shiren5_sw/main_uncompressed.bin}"

if [[ ! -f "${MAIN_BIN}" ]]; then
    echo "ERROR: Uncompressed Switch main NSO not found at: ${MAIN_BIN}" >&2
    echo "Usage: $0 /path/to/main_uncompressed.bin" >&2
    exit 1
fi

rm -rf "${SCRIPT_DIR}/release"
mkdir -p "${SCRIPT_DIR}/release"

"${PYTHON}" "${SCRIPT_DIR}/patch_shiren5_switch.py" \
    "${MAIN_BIN}" \
    "${SCRIPT_DIR}/release" \
    --version "${VERSION}"

echo ""
echo "Build complete (v${VERSION}):"
find "${SCRIPT_DIR}/release" -type f | sort
