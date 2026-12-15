#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
VERSION="${1:-$(cat "${SCRIPT_DIR}/VERSION")}"
SRC_DIR="${SCRIPT_DIR}/src"
OUT_DIR="${SCRIPT_DIR}/release/linux"
BUILD_TMP="${SCRIPT_DIR}/build_tmp"
OUT_BIN="${OUT_DIR}/typevivors_${VERSION}_linux"

echo "=== Building Typevivors ${VERSION} for Linux Terminal (GCC) ==="

mkdir -p "${OUT_DIR}" "${BUILD_TMP}/objs_linux"

GAME_SRCS=(
  jutsu.c
  world.c
  render.c
  main.c
  platform_linux.c
)

OBJS=()
for src in "${GAME_SRCS[@]}"; do
  obj="${BUILD_TMP}/objs_linux/${src}.o"
  gcc -O2 -Wall -Wextra -I"${SRC_DIR}" -c "${SRC_DIR}/${src}" -o "${obj}"
  OBJS+=("${obj}")
done

gcc -O2 "${OBJS[@]}" -lm -o "${OUT_BIN}"

echo "=== Successfully built ${OUT_BIN} ==="
echo "Run from ${SCRIPT_DIR} with: ./release/linux/typevivors_${VERSION}_linux"
