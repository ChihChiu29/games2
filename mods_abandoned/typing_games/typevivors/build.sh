#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
VERSION="${1:-$(cat "${SCRIPT_DIR}/VERSION")}"
SRC_DIR="${SCRIPT_DIR}/src"
DJGPP_BIN="/home/chih/Workspace/git/games2/old_mods/NH5/NetHack/lib/djgpp/bin"
CWSDPMI_EXE="/home/chih/Workspace/git/games2/old_mods/NH5/NetHack/lib/djgpp/cwsdpmi/bin/CWSDPMI.EXE"
OUT_DIR="${SCRIPT_DIR}/release/dos"
BUILD_TMP="${SCRIPT_DIR}/build_tmp"
OUT_ZIP="${OUT_DIR}/typevivors_${VERSION}_dospure.zip"

export PATH="${DJGPP_BIN}:${PATH}"

CC_DOS="${DJGPP_BIN}/i586-pc-msdosdjgpp-gcc"
STRIP_DOS="${DJGPP_BIN}/i586-pc-msdosdjgpp-strip"

echo "=== Building Typevivors ${VERSION} for DOS (DJGPP) ==="

mkdir -p "${OUT_DIR}" "${BUILD_TMP}/objs_dos"

GAME_SRCS=(
  jutsu.c
  world.c
  render.c
  main.c
  platform_dos.c
)

OBJS=()
for src in "${GAME_SRCS[@]}"; do
  obj="${BUILD_TMP}/objs_dos/${src}.o"
  ${CC_DOS} -O2 -Wall -Wextra -I"${SRC_DIR}" -c "${SRC_DIR}/${src}" -o "${obj}"
  OBJS+=("${obj}")
done

${CC_DOS} -O2 "${OBJS[@]}" -lm -o "${BUILD_TMP}/TYPEVIVR.EXE"
${STRIP_DOS} "${BUILD_TMP}/TYPEVIVR.EXE"

STAGE_DIR="${BUILD_TMP}/stage"
rm -rf "${STAGE_DIR}"
mkdir -p "${STAGE_DIR}"

cp -f "${BUILD_TMP}/TYPEVIVR.EXE" "${STAGE_DIR}/TYPEVIVR.EXE"
cp -f "${CWSDPMI_EXE}" "${STAGE_DIR}/CWSDPMI.EXE"

cat > "${STAGE_DIR}/DOSBOX.BAT" << 'EOF'
@ECHO OFF
TYPEVIVR.EXE
EOF

rm -f "${OUT_ZIP}"
(cd "${STAGE_DIR}" && zip -rq "${OUT_ZIP}" .)
rm -rf "${STAGE_DIR}"

echo "=== Successfully built ${OUT_ZIP} ($(du -h "${OUT_ZIP}" | cut -f1)) ==="
