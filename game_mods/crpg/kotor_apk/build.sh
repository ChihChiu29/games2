#!/usr/bin/env bash
set -euo pipefail

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
VERSION="$(tr -d '[:space:]' < "$DIR/VERSION")"
SRC_APK="$DIR/star-wars-kotor-mod-1.0.43_apkvision.apk"
OUT_APK="$DIR/release/StarWarsKOTOR_v1.0.43_mod${VERSION}.apk"

if [[ ! -f "$SRC_APK" ]]; then
    echo "ERROR: Source APK not found: $SRC_APK" >&2
    exit 1
fi

mkdir -p "$DIR/release"
python3 "$DIR/patch_kotor_apk.py" \
    --input "$SRC_APK" \
    --output "$OUT_APK" \
    --gold-mult 10 \
    --xp-shift 1 \
    --skill-bonus 2
