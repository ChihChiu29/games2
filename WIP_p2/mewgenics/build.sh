#!/usr/bin/env bash
set -euo pipefail

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
VERSION="$(tr -d '[:space:]' < "$DIR/VERSION")"
SRC_EXE="$DIR/Mewgenics_orig.exe"
SRC_RAR="$DIR/Mewgenics.v2026.09.08.rar"
OUT_ZIP="$DIR/release/Mewgenics_v2026.09.08_mod${VERSION}.zip"

if [[ ! -f "$SRC_EXE" ]]; then
    echo "ERROR: Original Mewgenics_orig.exe not found in $DIR" >&2
    echo "Extract Mewgenics.v2026.09.08/game/Mewgenics.exe from $SRC_RAR as $SRC_EXE first." >&2
    exit 1
fi

mkdir -p "$DIR/release"
python3 "$DIR/patch_mewgenics.py" \
    --input "$SRC_EXE" \
    --output-zip "$OUT_ZIP" \
    --coin-mult 5 \
    --food-mult 3 \
    --reroll-bonus 2 \
    --mana-bonus 2
