#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
VERSION="$(tr -d '[:space:]' < "${SCRIPT_DIR}/VERSION")"
PYTHON="${PYTHON:-/home/chih/Workspace/venv/bin/python3}"
KEYS="${KEYS:-/home/chih/.local/share/eden/keys/prod.keys}"
ORIG_NSP="${ORIG_NSP:-${SCRIPT_DIR}/original/daifugou_orig.nsp}"
OUT_NSP="${SCRIPT_DIR}/release/daifugou_switch_mod${VERSION}.nsp"

if [[ ! -f "${ORIG_NSP}" ]]; then
  echo "ERROR: Original NSP not found at ${ORIG_NSP}" >&2
  exit 1
fi
if [[ ! -f "${KEYS}" ]]; then
  echo "ERROR: prod.keys not found at ${KEYS}" >&2
  exit 1
fi

mkdir -p "${SCRIPT_DIR}/release"
rm -f "${SCRIPT_DIR}/release/"*.nsp

echo "=== Building Daifugou Switch Mod v${VERSION} ==="
"${PYTHON}" "${SCRIPT_DIR}/src/patch_daifugou.py" \
  --input "${ORIG_NSP}" \
  --output "${OUT_NSP}" \
  --keys "${KEYS}"

echo ""
echo "=== Verifying ${OUT_NSP} ==="
"${PYTHON}" "${SCRIPT_DIR}/src/verify_daifugou.py" \
  --orig "${ORIG_NSP}" \
  --patched "${OUT_NSP}" \
  --keys "${KEYS}"
