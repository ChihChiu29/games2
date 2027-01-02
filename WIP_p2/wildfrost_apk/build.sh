#!/usr/bin/env bash
set -euo pipefail

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
VERSION="$(tr -d '[:space:]' < "$DIR/VERSION")"
SRC_APK="$DIR/Wildfrost-v1.2.4-unlocked-apkvision.apk"
OUT_APK="$DIR/release/Wildfrost_v1.2.4_mod${VERSION}.apk"

if [[ ! -f "$SRC_APK" ]]; then
    echo "ERROR: Source APK not found: $SRC_APK" >&2
    exit 1
fi

mkdir -p "$DIR/release"
python3 "$DIR/patch_wf_apk.py" \
    --input "$SRC_APK" \
    --output "$OUT_APK" \
    --gold-mult 5 \
    --hand-bonus 1 \
    --charm-bonus 1 \
    --comp-bonus 1
