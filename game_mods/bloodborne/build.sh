#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
VERSION="$(tr -d '[:space:]' < VERSION)"
PYTHON="${PYTHON:-/home/chih/Workspace/venv/bin/python3}"
[ -x "$PYTHON" ] || PYTHON="python3"

mkdir -p release

# Regenerate patch_bloodborne_eboot.py (outside release/)
"$PYTHON" build_bb_patch.py

# Produce the patched eboot.bin artifact inside release/
if [ -f bloodborne_eboot.bin ]; then
    cp bloodborne_eboot.bin release/eboot.bin
    "$PYTHON" patch_bloodborne_eboot.py release/eboot.bin
    rm -f release/eboot.bin.bak
    echo "Built Bloodborne v${VERSION} -> release/eboot.bin"
fi

ls -lh release/
