#!/usr/bin/env bash
set -euo pipefail

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
VERSION="$(tr -d '[:space:]' < "$DIR/VERSION")"
SRC_XCI="$DIR/Into_The_Breach_v262144.xci"
OUT_XCI="$DIR/release/IntoTheBreach_Switch_v262144_mod${VERSION}.xci"

if [[ ! -f "$SRC_XCI" ]]; then
  echo "Error: Source XCI not found: $SRC_XCI" >&2
  exit 1
fi

mkdir -p "$DIR/release"
python3 "$DIR/patch_itb_switch.py" \
  --input-xci "$SRC_XCI" \
  --out-xci "$OUT_XCI"
