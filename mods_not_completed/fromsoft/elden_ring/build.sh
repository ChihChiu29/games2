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
    src/dinput8.c src/dinput8.def \
    -o release/dinput8.dll \
    -lkernel32 -luser32

rm -f release/*.lib release/*.pdb
echo "Built Elden Ring v${VERSION} -> release/dinput8.dll"
ls -lh release/
file release/dinput8.dll
