#!/usr/bin/env bash
set -euo pipefail

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
VERSION="$(tr -d '[:space:]' < "$DIR/VERSION")"
ORIG_DIR="$DIR/orig"
OUT_ZIP="$DIR/release/DeadCells_v2026.06.19_mod${VERSION}.zip"

if [[ ! -f "$ORIG_DIR/deadcells.exe" || ! -f "$ORIG_DIR/deadcells_gl.exe" ]]; then
    echo "ERROR: Original deadcells.exe and deadcells_gl.exe not found in $ORIG_DIR" >&2
    echo "Extract them from Dead.Cells.v2026.06.19.rar into $ORIG_DIR first." >&2
    exit 1
fi

mkdir -p "$DIR/release"
rm -f "$DIR"/release/*.exe "$DIR"/release/*.txt "$DIR"/release/*.zip
python3 "$DIR/patch_deadcells.py" \
    --orig-dir "$ORIG_DIR" \
    --output-zip "$OUT_ZIP" \
    --version "$VERSION"
ls -lh "$OUT_ZIP"
