#!/usr/bin/env bash
set -euo pipefail

# DCSS Chaos Edition (0.34.1) reproducible build script
# Targets: --windows, --android, --linux, or --all (default: --windows --android)

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SRC_DIR="$ROOT_DIR/src/crawl-ref/source"
REL_DIR="$ROOT_DIR/release"
TOOLS_DIR="$ROOT_DIR/tools"
VERSION="$(tr -d '[:space:]' < "$ROOT_DIR/VERSION")"
BASE_VER="0.34.1"

PYTHON_BIN="${PYTHON_BIN:-/usr/bin/python3}"
JAVA_HOME="${JAVA_HOME:-/home/chih/.jdks/jdk-21.0.13.1+2}"
ANDROID_SDK="${ANDROID_SDK:-/home/chih/Android/Sdk}"
BUILD_TOOLS="$ANDROID_SDK/build-tools/35.0.0"
GRADLE_BIN="$TOOLS_DIR/gradle-8.13/bin/gradle"
MINGW_BIN="$(ls -d "$TOOLS_DIR"/llvm-mingw-*/bin 2>/dev/null | head -n1 || true)"

# Auto-cap parallel compile jobs based on RAM (~2 GiB per C++ job) to avoid OOM
if [ -z "${JOBS:-}" ]; then
    CPU_CORES="$(nproc 2>/dev/null || echo 1)"
    RAM_GIB="$(awk '/MemTotal:/ { printf "%d", $2 / 1048576 }' /proc/meminfo 2>/dev/null || echo 4)"
    RAM_JOBS=$(( RAM_GIB / 2 ))
    [ "$RAM_JOBS" -lt 1 ] && RAM_JOBS=1
    [ "$RAM_JOBS" -gt 4 ] && [ "$RAM_GIB" -le 12 ] && RAM_JOBS=4
    JOBS=$(( CPU_CORES < RAM_JOBS ? CPU_CORES : RAM_JOBS ))
fi
echo "Using JOBS=$JOBS (override with JOBS=<n>)"

mkdir -p "$REL_DIR" "$TOOLS_DIR"

# Sync source tree into a per-target build directory so Android, Windows, and
# Linux builds keep independent compflag.h, build.h, .cflags, and object caches
# (preventing full rebuilds when switching targets).
sync_build_tree() {
    local dst="$1"
    mkdir -p "$dst"
    rsync -a --checksum \
        --exclude='.git/' \
        --exclude='crawl-ref/source/*.o' \
        --exclude='crawl-ref/source/*.d' \
        --exclude='crawl-ref/source/*.a' \
        --exclude='crawl-ref/source/*.exe' \
        --exclude='crawl-ref/source/crawl' \
        --exclude='crawl-ref/source/.cflags' \
        --exclude='crawl-ref/source/build.h' \
        --exclude='crawl-ref/source/compflag.h' \
        --exclude='crawl-ref/source/config.h' \
        --exclude='crawl-ref/source/rltiles/*.o' \
        --exclude='crawl-ref/source/rltiles/tilegen' \
        --exclude='crawl-ref/source/contrib/build/' \
        --exclude='crawl-ref/source/contrib/install/' \
        --exclude='crawl-ref/source/android-project/.gradle/' \
        --exclude='crawl-ref/source/android-project/local.properties' \
        --exclude='crawl-ref/source/android-project/app/build/' \
        --exclude='crawl-ref/source/android-project/app/.cxx/' \
        --exclude='crawl-ref/source/android-project/app/build.gradle' \
        --exclude='crawl-ref/source/android-project/app/src/main/assets/' \
        "$ROOT_DIR/src/" "$dst/"
}

BUILD_WIN=0
BUILD_ANDROID=0
BUILD_LINUX=0
BUILD_SWITCH=0

if [ $# -eq 0 ]; then
    BUILD_WIN=1
    BUILD_ANDROID=1
else
    for arg in "$@"; do
        case "$arg" in
            --windows) BUILD_WIN=1 ;;
            --android) BUILD_ANDROID=1 ;;
            --linux)   BUILD_LINUX=1 ;;
            --switch)  BUILD_SWITCH=1 ;;
            --all)     BUILD_WIN=1; BUILD_ANDROID=1; BUILD_LINUX=1; BUILD_SWITCH=1 ;;
            *) echo "Usage: $0 [--windows] [--android] [--linux] [--switch] [--all]"; exit 1 ;;
        esac
    done
fi

if [ "$BUILD_LINUX" -eq 1 ]; then
    echo "=== Building Linux x86_64 Tiles AppImage (v$VERSION, JOBS=$JOBS) ==="
    LINUX_DIR="$TOOLS_DIR/build-linux"
    LINUX_SRC="$LINUX_DIR/crawl-ref/source"
    sync_build_tree "$LINUX_DIR"
    GIT_DIR="$ROOT_DIR/src/.git" make -C "$LINUX_SRC" -j"$JOBS" TILES=y \
        PROPORTIONAL_FONT=dat/tiles/DejaVuSans.ttf \
        MONOSPACED_FONT=dat/tiles/DejaVuSansMono.ttf \
        PYTHON="$PYTHON_BIN"
    cp -p "$LINUX_SRC/crawl" "$TOOLS_DIR/crawl-linux-tiles"

    APPIMAGETOOL="$TOOLS_DIR/appimagetool-x86_64.AppImage"
    if [ ! -x "$APPIMAGETOOL" ]; then
        echo "ERROR: appimagetool not found at $APPIMAGETOOL"
        exit 1
    fi

    PKG_DIR="$LINUX_SRC/build-linux-pkg"
    APPDIR="$PKG_DIR/dcss-chaos.AppDir"
    rm -rf "$PKG_DIR"
    mkdir -p "$APPDIR/usr/bin" "$APPDIR/usr/lib"
    cp -p "$LINUX_SRC/crawl" "$APPDIR/usr/bin/crawl"
    strip --strip-unneeded "$APPDIR/usr/bin/crawl" 2>/dev/null || true

    # Bundle non-core shared libraries (SDL2, SDL2_image, freetype, image codecs, etc.)
    # while keeping core system/GPU/audio/X11/Wayland/glibc libs from the host (AppImage-style)
    BUNDLE_LIBS=(
        libSDL2-2.0.so.0
        libSDL2_image-2.0.so.0
        libfreetype.so.6
        libpng16.so.16
        libjpeg.so.8
        libtiff.so.6
        libwebp.so.7
        libwebpdemux.so.2
        libsharpyuv.so.0
        libLerc.so.4
        libjbig.so.0
        libdeflate.so.0
        libbrotlidec.so.1
        libbrotlicommon.so.1
        libbz2.so.1.0
        libzstd.so.1
        liblzma.so.5
        libdecor-0.so.0
        libsamplerate.so.0
        libxkbcommon.so.0
        libXss.so.1
        libXcursor.so.1
        libXi.so.6
        libXrandr.so.2
    )
    for libname in "${BUNDLE_LIBS[@]}"; do
        libpath="$(ldd "$APPDIR/usr/bin/crawl" | awk -v n="$libname" '$1 == n && $3 ~ /^\// { print $3; exit }')"
        if [ -n "$libpath" ] && [ -f "$libpath" ]; then
            cp -L "$libpath" "$APPDIR/usr/lib/$libname"
        fi
    done
    if command -v patchelf >/dev/null 2>&1; then
        patchelf --set-rpath '$ORIGIN/../lib' "$APPDIR/usr/bin/crawl" 2>/dev/null || true
        for so in "$APPDIR/usr/lib/"*.so*; do
            patchelf --set-rpath '$ORIGIN' "$so" 2>/dev/null || true
        done
    fi

    cp -r "$LINUX_SRC/dat" "$APPDIR/usr/dat"
    cp -p "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf" \
          "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf" "$APPDIR/usr/dat/tiles/" 2>/dev/null || \
    cp -p "$LINUX_SRC/contrib/fonts/DejaVuSans.ttf" \
          "$LINUX_SRC/contrib/fonts/DejaVuSansMono.ttf" "$APPDIR/usr/dat/tiles/"
    cp -r "$LINUX_DIR/crawl-ref/settings" "$APPDIR/usr/settings"
    cp -p "$LINUX_DIR/crawl-ref/README.txt" "$LINUX_DIR/crawl-ref/CREDITS.txt" "$APPDIR/usr/" 2>/dev/null || true
    cp -p "$LINUX_SRC/dat/tiles/stone_soup_icon-512x512.png" "$APPDIR/dcss-chaos.png"
    cat > "$APPDIR/dcss-chaos.desktop" << 'EOF'
[Desktop Entry]
Type=Application
Name=DCSS Chaos Edition
Exec=AppRun
Icon=dcss-chaos
Categories=Game;RolePlaying;
Terminal=false
EOF
    cat > "$APPDIR/AppRun" << 'EOF'
#!/usr/bin/env bash
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
export LD_LIBRARY_PATH="$HERE/usr/lib${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
DATA_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/dcss-chaos"
SAVE_DIR="$DATA_DIR/saves"
mkdir -p "$SAVE_DIR"
cd "$HERE/usr"
exec "$HERE/usr/bin/crawl" -dir "$SAVE_DIR" -rc "$HERE/usr/settings/init.txt" "$@"
EOF
    chmod +x "$APPDIR/AppRun" "$APPDIR/usr/bin/crawl"

    OUT_LINUX_APPIMAGE="$REL_DIR/dcss-chaos-${BASE_VER}-mod${VERSION}-linux-x86_64-tiles.AppImage"
    rm -f "$REL_DIR"/dcss-chaos-"${BASE_VER}"-mod*-linux-x86_64-tiles.zip \
          "$REL_DIR"/dcss-chaos-"${BASE_VER}"-mod*-linux-x86_64-tiles.AppImage \
          "$OUT_LINUX_APPIMAGE"
    ARCH=x86_64 "$APPIMAGETOOL" --appimage-extract-and-run "$APPDIR" "$OUT_LINUX_APPIMAGE"
    chmod +x "$OUT_LINUX_APPIMAGE"
    rm -rf "$PKG_DIR"
    echo "Built: $OUT_LINUX_APPIMAGE"
fi

if [ "$BUILD_ANDROID" -eq 1 ]; then
    echo "=== Building Android Release APK (v$VERSION, JOBS=$JOBS) ==="
    AND_DIR="$TOOLS_DIR/build-android"
    AND_SRC="$AND_DIR/crawl-ref/source"
    sync_build_tree "$AND_DIR"
    printf "sdk.dir=%s\n" "$ANDROID_SDK" > "$AND_SRC/android-project/local.properties"
    if [ -f "$AND_SRC/android-project/app/build.gradle" ] && \
       ! grep -q "arguments '-j${JOBS}'" "$AND_SRC/android-project/app/build.gradle"; then
        rm -f "$AND_SRC/android-project/app/build.gradle"
    fi
    GIT_DIR="$ROOT_DIR/src/.git" make -C "$AND_SRC" ANDROID=100 NPROC="$JOBS" PYTHON="$PYTHON_BIN" android
    JAVA_HOME="$JAVA_HOME" ANDROID_HOME="$ANDROID_SDK" ANDROID_SDK_ROOT="$ANDROID_SDK" \
        GRADLE_OPTS="-Xmx1024m -XX:MaxMetaspaceSize=384m" \
        "$GRADLE_BIN" -p "$AND_SRC/android-project" \
        --no-daemon --max-workers="$JOBS" \
        -Dorg.gradle.jvmargs="-Xmx1024m -XX:MaxMetaspaceSize=384m -Dfile.encoding=UTF-8" \
        :app:assembleRelease

    KEYSTORE="$TOOLS_DIR/dcss-chaos.keystore"
    if [ ! -f "$KEYSTORE" ]; then
        "$JAVA_HOME/bin/keytool" -genkeypair -v -keystore "$KEYSTORE" \
            -storepass dcsschaos -keypass dcsschaos -alias dcsschaos \
            -keyalg RSA -keysize 2048 -validity 10000 \
            -dname "CN=DCSS Chaos, OU=Mod, O=Games2, L=Local, S=Local, C=US"
    fi

    UNSIGNED="$AND_SRC/android-project/app/build/outputs/apk/release/app-release-unsigned.apk"
    ALIGNED="$TOOLS_DIR/app-release-aligned.apk"
    OUT_APK="$REL_DIR/dcss-chaos-${BASE_VER}-mod${VERSION}.apk"

    "$BUILD_TOOLS/zipalign" -f -p 4 "$UNSIGNED" "$ALIGNED"
    PATH="$JAVA_HOME/bin:$PATH" "$BUILD_TOOLS/apksigner" sign \
        --ks "$KEYSTORE" --ks-pass pass:dcsschaos --key-pass pass:dcsschaos \
        --ks-key-alias dcsschaos --v1-signing-enabled true \
        --v2-signing-enabled true --v3-signing-enabled true \
        --out "$OUT_APK" "$ALIGNED"
    rm -f "$ALIGNED" "${OUT_APK}.idsig"
    "$BUILD_TOOLS/zipalign" -c -p 4 "$OUT_APK"
    PATH="$JAVA_HOME/bin:$PATH" "$BUILD_TOOLS/apksigner" verify --verbose "$OUT_APK"
    echo "Built: $OUT_APK"
fi

if [ "$BUILD_WIN" -eq 1 ]; then
    echo "=== Building Windows x64 Tiles ZIP (v$VERSION, JOBS=$JOBS) ==="
    if [ -z "$MINGW_BIN" ]; then
        echo "ERROR: llvm-mingw not found under $TOOLS_DIR"
        exit 1
    fi
    WIN_DIR="$TOOLS_DIR/build-windows"
    WIN_SRC="$WIN_DIR/crawl-ref/source"
    sync_build_tree "$WIN_DIR"
    rm -rf "$WIN_SRC/build-win"
    GIT_DIR="$ROOT_DIR/src/.git" PATH="$MINGW_BIN:$PATH" make -C "$WIN_SRC" -j"$JOBS" \
        CROSSHOST=x86_64-w64-mingw32 WINARCH=win64 TILES=y FORCE_SSE=y \
        DESTDIR=build-win/stone_soup-tiles-0.34 PYTHON="$PYTHON_BIN" install
    cp -p "$WIN_DIR/crawl-ref/README.txt" "$WIN_DIR/crawl-ref/README.pdf" "$WIN_DIR/crawl-ref/CREDITS.txt" \
        "$WIN_SRC/build-win/stone_soup-tiles-0.34/" 2>/dev/null || true
    OUT_ZIP="$REL_DIR/dcss-chaos-${BASE_VER}-mod${VERSION}-win64-tiles.zip"
    rm -f "$OUT_ZIP"
    (cd "$WIN_SRC/build-win" && zip -6qr "$OUT_ZIP" stone_soup-tiles-0.34)
    rm -rf "$WIN_SRC/build-win"
    echo "Built: $OUT_ZIP"
fi

if [ "$BUILD_SWITCH" -eq 1 ]; then
    echo "=== Building Nintendo Switch Gamecard XCI (v$VERSION, JOBS=$JOBS) ==="
    JOBS="$JOBS" bash "$TOOLS_DIR/build-switch.sh"
fi

ls -lh "$REL_DIR"
