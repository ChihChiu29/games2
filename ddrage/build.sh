#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

VERSION="$(tr -d '[:space:]' < VERSION)"
DJGPP_DIR="../portlibs/djgpp"
CWSDPMI="../old_mods/myq2/src/q2dos/CWSDPMI.EXE"
OUT_ZIP="release/ddrage_${VERSION}.zip"
STAGE="build_tmp/pkg"

if [[ ! -x "${DJGPP_DIR}/bin/i586-pc-msdosdjgpp-gcc" ]]; then
  echo "Error: DJGPP cross-compiler not found at ${DJGPP_DIR}" >&2
  exit 1
fi
if [[ ! -f "${CWSDPMI}" ]]; then
  echo "Error: CWSDPMI.EXE not found at ${CWSDPMI}" >&2
  exit 1
fi

export PATH="${DJGPP_DIR}/bin:${DJGPP_DIR}/i586-pc-msdosdjgpp/bin:${PATH}"

mkdir -p build_tmp release
rm -rf "${STAGE}"
mkdir -p "${STAGE}"

echo "=== [1/3] Compiling DDRAGE.EXE (v${VERSION}, DJGPP 32-bit DOS) ==="
i586-pc-msdosdjgpp-gcc -std=gnu99 -Wall -Wextra -O2 -fomit-frame-pointer \
  src/main.c src/vga.c src/input.c src/sound.c src/sprites.c src/game.c src/assets_data.c \
  -lm -o build_tmp/ddrage.exe
i586-pc-msdosdjgpp-strip build_tmp/ddrage.exe
cp build_tmp/ddrage.exe "${STAGE}/DDRAGE.EXE"

echo "=== [2/3] Staging DOSBox-Pure package ==="
cp "${CWSDPMI}" "${STAGE}/CWSDPMI.EXE"
printf '@echo off\r\nDDRAGE.EXE\r\n' > "${STAGE}/DOSBOX.BAT"

echo "=== [3/3] Packing ${OUT_ZIP} ==="
rm -f "${OUT_ZIP}"
(cd "${STAGE}" && zip -rq "../../${OUT_ZIP}" .)
unzip -tq "${OUT_ZIP}"
ls -lh "${OUT_ZIP}"
