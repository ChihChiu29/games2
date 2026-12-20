#!/usr/bin/env bash
set -euo pipefail

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
VERSION="$(tr -d '[:space:]' < "$DIR/VERSION")"
SRC_APK="$DIR/Planescape-Torment-Enhanced-Edition-v3.1.3.1-full-apkvision.apk"
OUT_APK="$DIR/release/PlanescapeTormentEE_v3.1.3.1_mod${VERSION}.apk"

if [[ ! -f "$SRC_APK" ]]; then
    echo "ERROR: Source APK not found: $SRC_APK" >&2
    exit 1
fi

mkdir -p "$DIR/release"
python3 "$DIR/patch_pst_apk.py" \
    --input "$SRC_APK" \
    --output "$OUT_APK" \
    --gold-mult 10 \
    --xp-shift 1 \
    --encumb-mult 10
