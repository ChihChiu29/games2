#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
VERSION="$(tr -d '[:space:]' < "$ROOT/VERSION")"
ORIG_DIR="$ROOT/original/unpacked"
OUT_ZIP="$ROOT/release/san5_mod_${VERSION}.zip"
STAGE_DIR="$(mktemp -d)"
trap 'rm -rf "$STAGE_DIR"' EXIT

if [[ ! -f "$ORIG_DIR/MAIN.EXE" ]]; then
    echo "ERROR: Original unpacked San5 files not found in $ORIG_DIR" >&2
    exit 1
fi

echo "=== [1/3] Patching MAIN.EXE (San5 Mod v${VERSION}) ==="
cp -a "$ORIG_DIR/." "$STAGE_DIR/"
python3 "$ROOT/src/patch_san5.py" "$STAGE_DIR/MAIN.EXE"

# Keep original PLAY.BAT + CDX.EXE intact, and wire DOSBOX.BAT to auto-run PLAY.BAT in DOSBox-Pure
printf '@ECHO OFF\r\nCALL PLAY.BAT\r\n' > "$STAGE_DIR/DOSBOX.BAT"

echo "=== [2/3] Packaging DOSBox-Pure ZIP: $OUT_ZIP ==="
mkdir -p "$ROOT/release"
rm -f "$OUT_ZIP"
(cd "$STAGE_DIR" && zip -1 -q -r "$OUT_ZIP" .)
ls -lh "$OUT_ZIP"

echo "=== [3/3] Verifying final DOSBox-Pure ZIP (static + concrete x86-16 exec) ==="
python3 "$ROOT/src/verify_san5.py" "$OUT_ZIP"

echo "==> Done: $OUT_ZIP"
