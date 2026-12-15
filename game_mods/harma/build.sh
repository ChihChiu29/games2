#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
VERSION="$(tr -d '[:space:]' < VERSION)"
PYTHON="${PYTHON:-/home/chih/Workspace/venv/bin/python3}"
[ -x "$PYTHON" ] || PYTHON="python3"
mkdir -p release

"$PYTHON" -m ziglang cc \
    -target x86_64-windows-gnu \
    -shared -O2 -Wall -Wextra \
    -DMOD_VERSION="\"${VERSION}\"" \
    src/version.c src/version.def \
    -o release/version.dll \
    -lkernel32

rm -f release/*.lib release/*.pdb
echo "Built HARMA Mod v${VERSION} -> release/version.dll"
ls -lh release/
file release/version.dll
