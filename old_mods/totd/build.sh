#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$ROOT_DIR/../.." && pwd)"
DKP="${DEVKITPRO:-$REPO_ROOT/game_mods/dcss/tools/devkitpro}"
CMAKE="$ROOT_DIR/tools/cmake-3.31.4-linux-x86_64/bin/cmake"
VERSION="$(tr -d '[:space:]' < "$ROOT_DIR/VERSION")"
JOBS="${JOBS:-$(nproc)}"

export DEVKITPRO="$DKP"

if [ ! -f "$ROOT_DIR/build-switch/CMakeCache.txt" ]; then
    "$CMAKE" -S "$ROOT_DIR/flycast" -B "$ROOT_DIR/build-switch" \
        -DCMAKE_TOOLCHAIN_FILE="$DKP/cmake/Switch.cmake" \
        -DCMAKE_BUILD_TYPE=Release \
        -DUSE_GLES=ON \
        -DUSE_OPENMP=OFF \
        -DUSE_VULKAN=OFF \
        -DTEST_AUTOMATION=OFF
fi

"$CMAKE" --build "$ROOT_DIR/build-switch" -j "$JOBS"

OUT_XCI="$ROOT_DIR/release/TypingOfTheDead-v${VERSION}-switch.xci"
python3 "$ROOT_DIR/pack-xci.py" \
    --elf "$ROOT_DIR/build-switch/flycast.elf" \
    --romfs-dir "$ROOT_DIR/romfs" \
    --icon "$ROOT_DIR/flycast/shell/switch/flycast.jpeg" \
    --title "The Typing of the Dead" \
    --title-id "0x0100707D000DC000" \
    --author "SEGA / Flycast Switch" \
    --version "$VERSION" \
    --dkp-bin "$DKP/tools/bin" \
    --out "$OUT_XCI"
