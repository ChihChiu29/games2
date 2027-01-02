#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$ROOT_DIR/../.." && pwd)"
VERSION="$(tr -d '[:space:]' < "$ROOT_DIR/VERSION")"
SRC_DIR="$ROOT_DIR/src"
BUILD_DIR="$ROOT_DIR/build"
REL_DIR="$ROOT_DIR/release"
PYTHON="python3"

BUILD_LINUX=0
BUILD_DOS=0

if [[ $# -eq 0 ]]; then
    BUILD_LINUX=1
    BUILD_DOS=1
else
    for arg in "$@"; do
        case "$arg" in
            --linux) BUILD_LINUX=1 ;;
            --dos)   BUILD_DOS=1 ;;
            --all)   BUILD_LINUX=1; BUILD_DOS=1 ;;
            *) echo "Unknown arg: $arg (use --linux | --dos | --all)" >&2; exit 1 ;;
        esac
    done
fi

SRCS=(
    "$SRC_DIR/cards.cpp"
    "$SRC_DIR/generals.cpp"
    "$SRC_DIR/engine.cpp"
    "$SRC_DIR/ai.cpp"
    "$SRC_DIR/audio.cpp"
    "$SRC_DIR/font.cpp"
    "$SRC_DIR/ui.cpp"
    "$SRC_DIR/main.cpp"
)

mkdir -p "$BUILD_DIR" "$REL_DIR"

if [[ "$BUILD_LINUX" -eq 1 ]]; then
    echo "=== [Linux] Building sanguosha v${VERSION} ==="
    mkdir -p "$BUILD_DIR/linux"
    g++ -std=c++17 -O2 -Wall -Wextra \
        -DSANGUOSHA_VERSION="\"$VERSION\"" \
        -I"$SRC_DIR" \
        $(pkg-config --cflags sdl2 freetype2) \
        "${SRCS[@]}" \
        $(pkg-config --libs sdl2 freetype2) -lz -lm -lpthread \
        -o "$BUILD_DIR/linux/sanguosha"
    echo "  built $BUILD_DIR/linux/sanguosha"
fi

if [[ "$BUILD_DOS" -eq 1 ]]; then
    echo "=== [DOS] Building SGS.EXE & Sanguosha-v${VERSION}-dos.zip ==="
    DJGPP_DIR="$REPO_ROOT/portlibs/djgpp"
    CWSDPMI="$REPO_ROOT/mods_abandoned/myq2/src/q2dos/CWSDPMI.EXE"
    if [[ ! -x "$DJGPP_DIR/bin/i586-pc-msdosdjgpp-g++" ]]; then
        echo "ERROR: DJGPP cross-compiler not found at $DJGPP_DIR" >&2
        exit 1
    fi
    if [[ ! -f "$CWSDPMI" ]]; then
        echo "ERROR: CWSDPMI.EXE not found at $CWSDPMI" >&2
        exit 1
    fi

    DOS_BUILD="$BUILD_DIR/dos"
    DOS_STAGE="$DOS_BUILD/pkg"
    rm -rf "$DOS_STAGE"
    mkdir -p "$DOS_BUILD" "$DOS_STAGE"

    "$PYTHON" "$ROOT_DIR/tools/pack_dos_assets.py" "$ROOT_DIR" "$DOS_STAGE/ASSETS.PAK"

    (
        export PATH="$DJGPP_DIR/bin:$DJGPP_DIR/i586-pc-msdosdjgpp/bin:$PATH"
        i586-pc-msdosdjgpp-g++ -std=gnu++17 -O3 -fomit-frame-pointer -Wall -Wextra -fno-exceptions \
            -DSANGUOSHA_VERSION="\"$VERSION\"" \
            -I"$SRC_DIR/dos" -I"$SRC_DIR" \
            "${SRCS[@]}" "$SRC_DIR/dos/dos_sdl.cpp" \
            -lm -o "$DOS_BUILD/sgs.exe"
        i586-pc-msdosdjgpp-strip "$DOS_BUILD/sgs.exe"
    )

    cp -f "$DOS_BUILD/sgs.exe" "$DOS_STAGE/SGS.EXE"
    cp -f "$CWSDPMI" "$DOS_STAGE/CWSDPMI.EXE"
    printf '@echo off\r\nSGS.EXE\r\n' > "$DOS_STAGE/DOSBOX.BAT"

    OUT_DOS_ZIP="$REL_DIR/Sanguosha-v${VERSION}-dos.zip"
    rm -f "$REL_DIR"/Sanguosha-v*-dos.zip
    (cd "$DOS_STAGE" && zip -rq "$OUT_DOS_ZIP" .)
    unzip -tq "$OUT_DOS_ZIP"
    ls -lh "$OUT_DOS_ZIP"
fi
