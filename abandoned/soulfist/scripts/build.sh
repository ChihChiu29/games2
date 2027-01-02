#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

TARGET="${1:-web}"
VERSION="$(tr -d '[:space:]' < VERSION)"
EMSDK_DIR="../portlibs/emsdk"
DJGPP_DIR="../portlibs/djgpp"
CWSDPMI="../old_mods/myq2/src/q2dos/CWSDPMI.EXE"
ANDROID_SDK="${ANDROID_SDK_ROOT:-${ANDROID_HOME:-$HOME/Android/Sdk}}"
ANDROID_SDL2="../portlibs/android/sdl2"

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

build_web() {
  local out_dir="build_tmp/web"
  local shell_tmp="build_tmp/web_shell_rendered.html"
  local out_zip="release/soulfist_${VERSION}_web.zip"
  mkdir -p "${out_dir}" release
  rm -rf "${out_dir:?}"/*

  if ! command -v emcc >/dev/null 2>&1; then
    if [[ -f "${EMSDK_DIR}/emsdk_env.sh" ]]; then
      # shellcheck disable=SC1090
      EMSDK_QUIET=1 source "${EMSDK_DIR}/emsdk_env.sh" >/dev/null
    else
      echo "ERROR: emcc not found and ${EMSDK_DIR}/emsdk_env.sh missing." >&2
      exit 1
    fi
  fi

  sed "s/{{VERSION}}/${VERSION}/g" src/platform/web_shell.html > "${shell_tmp}"
  echo "=== [WEB] Compiling soulfist v${VERSION} (Emscripten WASM / itch.io) ==="
  emcc -std=gnu99 -O2 -Wall -Wextra -Isrc/core \
    "${CORE_SRCS[@]}" src/platform/plat_sdl.c \
    -s USE_SDL=2 \
    -s ALLOW_MEMORY_GROWTH=1 \
    -s INITIAL_MEMORY=33554432 \
    -s EXPORTED_FUNCTIONS='["_main","_web_on_saves_ready","_web_set_weapon","_web_spawn_enemy"]' \
    -s EXPORTED_RUNTIME_METHODS='["FS","IDBFS"]' \
    -lidbfs.js \
    --shell-file "${shell_tmp}" \
    -lm \
    -o "${out_dir}/index.html"

  # Also emit /test.html (boots straight into the Odachi vs Iron Ronin combat feel sandbox)
  sed 's|<head>|<head><script>window.SOULFIST_TEST_ARENA = 1;</script>|' "${out_dir}/index.html" > "${out_dir}/test.html"

  # Zip only web outputs (index.html, test.html, index.js, index.wasm) for itch.io upload
  rm -f release/soulfist_*_web.zip
  (cd "${out_dir}" && zip -rq "../../${out_zip}" .)
  unzip -tq "${out_zip}"
  ls -lh "${out_dir}" "${out_zip}"
}

build_pc() {
  local stage="build_tmp/pkg_pc"
  local out_zip="release/soulfist_${VERSION}_pc_linux.zip"
  mkdir -p build_tmp release
  rm -rf "${stage}"
  mkdir -p "${stage}"
  echo "=== [PC/Linux] Compiling build_tmp/soulfist_linux (v${VERSION}, SDL2) ==="
  gcc -std=gnu99 -Wall -Wextra -O2 -Isrc/core \
    "${CORE_SRCS[@]}" src/platform/plat_sdl.c \
    $(sdl2-config --cflags --libs) -lm -o build_tmp/soulfist_linux
  cp build_tmp/soulfist_linux "${stage}/soulfist"
  chmod +x "${stage}/soulfist"
  rm -f release/soulfist_*_pc_linux.zip
  (cd "${stage}" && zip -rq "../../${out_zip}" .)
  unzip -tq "${out_zip}"
  ls -lh build_tmp/soulfist_linux "${out_zip}"
}

build_android() {
  local build_dir="build_tmp/android_arm64"
  local ndk_dir=""
  if [[ -d "${ANDROID_SDK}/ndk/28.2.13676358" ]]; then
    ndk_dir="${ANDROID_SDK}/ndk/28.2.13676358"
  elif [[ -d "${ANDROID_SDK}/ndk" ]]; then
    ndk_dir="$(find "${ANDROID_SDK}/ndk" -mindepth 1 -maxdepth 1 -type d | sort | tail -n 1)"
  fi
  if [[ -z "${ndk_dir}" || ! -f "${ndk_dir}/build/cmake/android.toolchain.cmake" ]]; then
    echo "ERROR: Android NDK not found under ${ANDROID_SDK}/ndk" >&2
    exit 1
  fi
  if [[ ! -d "${ANDROID_SDL2}/include" || ! -f "${ANDROID_SDL2}/lib/libSDL2.so" ]]; then
    echo "ERROR: Prebuilt Android SDL2 missing under ${ANDROID_SDL2}" >&2
    exit 1
  fi
  if ! command -v cmake >/dev/null 2>&1; then
    echo "ERROR: cmake not found in PATH." >&2
    exit 1
  fi
  echo "=== [Android] Compiling libmain.so (v${VERSION}, arm64-v8a, NDK $(basename "${ndk_dir}")) ==="
  mkdir -p "${build_dir}"
  cmake -S src/android -B "${build_dir}" \
    -DCMAKE_TOOLCHAIN_FILE="${ndk_dir}/build/cmake/android.toolchain.cmake" \
    -DANDROID_ABI=arm64-v8a \
    -DANDROID_PLATFORM=android-24 \
    -DCMAKE_BUILD_TYPE=Release \
    -DSDL2_INCLUDE_DIR="$(cd "${ANDROID_SDL2}/include/SDL2" && pwd)" \
    -DSDL2_LIB="$(cd "${ANDROID_SDL2}/lib" && pwd)/libSDL2.so"
  cmake --build "${build_dir}" --parallel
  ls -lh "${build_dir}/libmain.so"
}

build_dos() {
  local stage="build_tmp/pkg_dos"
  local out_zip="release/soulfist_${VERSION}_dos.zip"
  mkdir -p build_tmp release
  rm -rf "${stage}"
  mkdir -p "${stage}"
  echo "=== [DOS/Legacy] Compiling SOULFIST.EXE (v${VERSION}, DJGPP 32-bit DOS) ==="
  (
    export PATH="${DJGPP_DIR}/bin:${DJGPP_DIR}/i586-pc-msdosdjgpp/bin:${PATH}"
    i586-pc-msdosdjgpp-gcc -std=gnu99 -Wall -Wextra -O2 -fomit-frame-pointer \
      -Isrc/core "${CORE_SRCS[@]}" src/platform/plat_dos.c \
      -lm -o build_tmp/soulfist.exe
    i586-pc-msdosdjgpp-strip build_tmp/soulfist.exe
  )
  cp build_tmp/soulfist.exe "${stage}/SOULFIST.EXE"
  cp "${CWSDPMI}" "${stage}/CWSDPMI.EXE"
  printf '@echo off\r\nSOULFIST.EXE\r\n' > "${stage}/DOSBOX.BAT"
  rm -f release/soulfist_*_dos.zip
  (cd "${stage}" && zip -rq "../../${out_zip}" .)
  unzip -tq "${out_zip}"
  ls -lh "${out_zip}"
}

case "${TARGET}" in
  web)     build_web ;;
  pc)      build_pc ;;
  linux)   build_pc ;;
  android) build_android ;;
  stable)  build_pc; build_android ;;
  dos)     build_dos ;;
  all)     build_web; build_pc; build_android ;;
  *)
    echo "Usage: $0 [web|pc|android|stable|dos|all]" >&2
    echo "  Default (iteration): web" >&2
    echo "  Stable releases:     stable (pc + android)" >&2
    exit 1
    ;;
esac
