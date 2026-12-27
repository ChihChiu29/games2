#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

TARGET="${1:-all}"
VERSION="$(tr -d '[:space:]' < VERSION)"
DJGPP_DIR="../portlibs/djgpp"
CWSDPMI="../old_mods/myq2/src/q2dos/CWSDPMI.EXE"
OUT_ZIP="release/soulfist_${VERSION}.zip"
STAGE="build_tmp/pkg"

CORE_SRCS=(
  src/core/fb.c
  src/core/input_buf.c
  src/core/data.c
  src/core/assets_data.c
  src/core/tilemap.c
  src/core/sprites.c
  src/core/save.c
  src/core/game.c
)

build_dos() {
  mkdir -p build_tmp release
  rm -rf "${STAGE}"
  mkdir -p "${STAGE}"
  echo "=== [DOS] Compiling SOULFIST.EXE (v${VERSION}, DJGPP 32-bit DOS) ==="
  (
    export PATH="${DJGPP_DIR}/bin:${DJGPP_DIR}/i586-pc-msdosdjgpp/bin:${PATH}"
    i586-pc-msdosdjgpp-gcc -std=gnu99 -Wall -Wextra -O2 -fomit-frame-pointer \
      -Isrc/core "${CORE_SRCS[@]}" src/platform/plat_dos.c \
      -lm -o build_tmp/soulfist.exe
    i586-pc-msdosdjgpp-strip build_tmp/soulfist.exe
  )
  cp build_tmp/soulfist.exe "${STAGE}/SOULFIST.EXE"
  cp "${CWSDPMI}" "${STAGE}/CWSDPMI.EXE"
  printf '@echo off\r\nSOULFIST.EXE\r\n' > "${STAGE}/DOSBOX.BAT"
  rm -f release/soulfist_*.zip
  (cd "${STAGE}" && zip -rq "../../${OUT_ZIP}" .)
  unzip -tq "${OUT_ZIP}"
  ls -lh "${OUT_ZIP}"
}

build_linux() {
  mkdir -p build_tmp
  echo "=== [Linux] Compiling build_tmp/soulfist_linux (v${VERSION}, SDL2) ==="
  gcc -std=gnu99 -Wall -Wextra -O2 -Isrc/core \
    "${CORE_SRCS[@]}" src/platform/plat_sdl.c \
    $(sdl2-config --cflags --libs) -lm -o build_tmp/soulfist_linux
  ls -lh build_tmp/soulfist_linux
}

case "${TARGET}" in
  dos)   build_dos ;;
  linux) build_linux ;;
  all)   build_dos; build_linux ;;
  *)     echo "Usage: $0 [dos|linux|all]" >&2; exit 1 ;;
esac
