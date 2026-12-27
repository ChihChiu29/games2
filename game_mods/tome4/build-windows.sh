#!/usr/bin/env bash
set -euo pipefail

# Repack portable Tales of Maj'Eyal 4 (1.7.6 + all 3 DLCs + latest tome-chaos-world.teaa) for Windows (.zip)
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ORIG_WIN="$SCRIPT_DIR/orig/win-1.7.6/t-engine4-windows-1.7.6"
BUILD_WIN="$SCRIPT_DIR/build-win"
REL_DIR="$SCRIPT_DIR/release"
VERSION="$(tr -d '[:space:]' < "$SCRIPT_DIR/VERSION")"

STAGE_NAME="tome4-1.7.6-mod${VERSION}"
STAGE_DIR="$BUILD_WIN/$STAGE_NAME"
OUT_ZIP="$REL_DIR/tome4-1.7.6-mod${VERSION}-windows.zip"

mkdir -p "$BUILD_WIN" "$REL_DIR"
rm -rf "$STAGE_DIR" "$OUT_ZIP"

echo "=== Staging Windows ToME4 v${VERSION} -> $STAGE_DIR ==="
cp -a "$ORIG_WIN" "$STAGE_DIR"

# Pack latest custom Lua addons from game_mods/tome4/mods/
if [ -d "$SCRIPT_DIR/mods" ]; then
    for mod_dir in "$SCRIPT_DIR"/mods/*/; do
        [ -f "$mod_dir/init.lua" ] || continue
        mod_name="$(basename "$mod_dir")"
        rm -f "$STAGE_DIR/game/addons/${mod_name}.teaa"
        echo "  Packing addon: ${mod_name}.teaa"
        (cd "$mod_dir" && zip -q -r "$STAGE_DIR/game/addons/${mod_name}.teaa" .)
    done
fi

echo "=== Zipping -> $OUT_ZIP ==="
(cd "$BUILD_WIN" && zip -q -1 -r "$OUT_ZIP" "$STAGE_NAME")
rm -rf "$STAGE_DIR"

echo "=== Built & verified Windows ZIP ==="
ls -lh "$OUT_ZIP"
unzip -l "$OUT_ZIP" | grep -E "t-engine\.exe|tome-chaos-world\.teaa"
