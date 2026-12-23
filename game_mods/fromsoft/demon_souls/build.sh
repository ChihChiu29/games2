#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
VERSION="$(tr -d '[:space:]' < VERSION)"
PYTHON="${PYTHON:-/home/chih/Workspace/venv/bin/python3}"
[ -x "$PYTHON" ] || PYTHON="python3"

mkdir -p release

# Regenerate patch_demonsouls_eboot.py (outside release/)
"$PYTHON" build_des_patch.py

# Produce the patched eboot.bin artifact inside release/
if [ -f demon_eboot.bin ]; then
    cp demon_eboot.bin release/eboot.bin
    "$PYTHON" patch_demonsouls_eboot.py release/eboot.bin
    rm -f release/eboot.bin.bak
    echo "Built Demon's Souls v${VERSION} -> release/eboot.bin"
fi

ls -lh release/
