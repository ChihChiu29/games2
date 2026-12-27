#!/usr/bin/env bash
set -euo pipefail

# Build portable Tales of Maj'Eyal 4 (T-Engine4 1.7.6 + all 3 DLCs + tome-chaos-world.teaa)
# for Linux x86_64 (.AppImage)
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
PORTLIBS_SW="$REPO_ROOT/portlibs/switch"
PORTLIBS_AND="$REPO_ROOT/portlibs/android"
PORTLIBS_LNX="$REPO_ROOT/portlibs/linux"
SRC="$SCRIPT_DIR/src/src"
BUILD="$SCRIPT_DIR/build-linux"
OBJ="$BUILD/obj"
REL_DIR="$SCRIPT_DIR/release"
VERSION="$(tr -d '[:space:]' < "$SCRIPT_DIR/VERSION")"
JOBS="${JOBS:-$(nproc)}"

mkdir -p "$OBJ" "$BUILD/include/GL" "$REL_DIR"

# 1. Build native x86_64 LuaJIT 2.1 static archive (with full JIT!)
LJ_DIR="$BUILD/luajit-src"
LJ_LIB="$BUILD/libluajit.a"
if [ ! -f "$LJ_LIB" ]; then
    echo "=== Building native x86_64 LuaJIT 2.1 ==="
    rm -rf "$LJ_DIR"
    cp -a "$PORTLIBS_SW/luajit-src" "$LJ_DIR"
    make -C "$LJ_DIR/src" -j"$JOBS" clean >/dev/null 2>&1 || true
    make -C "$LJ_DIR/src" -j"$JOBS" BUILDMODE=static libluajit.a
    cp -f "$LJ_DIR/src/libluajit.a" "$LJ_LIB"
fi

# 2. Minimal GL/glu.h + stub (avoids libGLU.so host dependency)
cp -f "$PORTLIBS_SW/glcompat/include/GL/glu.h" "$BUILD/include/GL/glu.h"
cat > "$BUILD/glu_stub.c" << 'EOF'
#include <GL/glu.h>
#include <stdlib.h>
struct GLUquadric { int dummy; };
const GLubyte *gluErrorString(GLenum error) {
    (void)error;
    return (const GLubyte *)"GL error";
}
GLUquadric *gluNewQuadric(void) { return (GLUquadric *)calloc(1, sizeof(GLUquadric)); }
void gluDeleteQuadric(GLUquadric *quad) { free(quad); }
void gluQuadricNormals(GLUquadric *quad, GLenum normal) { (void)quad; (void)normal; }
void gluQuadricTexture(GLUquadric *quad, GLboolean texture) { (void)quad; (void)texture; }
void gluSphere(GLUquadric *quad, GLdouble radius, GLint slices, GLint stacks) {
    (void)quad; (void)radius; (void)slices; (void)stacks;
}
EOF

PKG_CFLAGS="$(pkg-config --cflags sdl2 SDL2_image freetype2 libpng16 vorbisfile ogg gl)"
PKG_LIBS="$(pkg-config --libs sdl2 SDL2_image freetype2 libpng16 vorbisfile vorbis ogg gl)"

COMMON_DEFS="-DSELFEXE_LINUX -DGLEW_STATIC -DTE4CORE_VERSION=17 -DTENGINE_HOME_PATH=\".t-engine\" -DPHYSFS_SUPPORTS_ZIP -DHAVE_MEMMOVE -DNDEBUG=1 -D_DEFAULT_VIDEOMODE_FLAGS_=0 -DluaL_reg=luaL_Reg"
COMMON_INC="-I$BUILD/include -I$SRC -I$SRC/luasocket -I$SRC/fov -I$SRC/expat -I$SRC/lxp -I$SRC/libtcod_import -I$SRC/physfs -I$SRC/zlib -I$SRC/bzip2 -I$LJ_DIR/src -I$PORTLIBS_AND/alcompat/include -I$PORTLIBS_AND/sdl2_ttf/include $PKG_CFLAGS"

CFLAGS="-O2 -std=gnu11 -fgnu89-inline $COMMON_DEFS $COMMON_INC -Wno-deprecated-declarations -Wno-implicit-function-declaration -Wno-incompatible-pointer-types -Wno-int-conversion"
CXXFLAGS="-O2 -std=gnu++11 $COMMON_DEFS $COMMON_INC"

compile_c() {
    local src="$1"
    local out="$2"
    if [ ! -f "$out" ] || [ "$src" -nt "$out" ]; then
        mkdir -p "$(dirname "$out")"
        echo "CC  $(basename "$src")"
        gcc $CFLAGS -c "$src" -o "$out"
    fi
}

compile_cxx() {
    local src="$1"
    local out="$2"
    if [ ! -f "$out" ] || [ "$src" -nt "$out" ]; then
        mkdir -p "$(dirname "$out")"
        echo "CXX $(basename "$src")"
        g++ $CXXFLAGS -c "$src" -o "$out"
    fi
}

echo "=== Compiling T-Engine4 sub-libraries (Linux x86_64) ==="
SUB_SRCS=(
    "$SRC"/physfs/*.c
    "$SRC"/physfs/archivers/*.c
    "$SRC"/physfs/platform/unix.c
    "$SRC"/physfs/platform/posix.c
    "$SRC"/zlib/*.c
    "$SRC"/luasocket/buffer.c
    "$SRC"/luasocket/except.c
    "$SRC"/luasocket/inet.c
    "$SRC"/luasocket/io.c
    "$SRC"/luasocket/luasocket.c
    "$SRC"/luasocket/options.c
    "$SRC"/luasocket/select.c
    "$SRC"/luasocket/tcp.c
    "$SRC"/luasocket/timeout.c
    "$SRC"/luasocket/udp.c
    "$SRC"/luasocket/usocket.c
    "$SRC"/luasocket/mime.c
    "$SRC"/fov/*.c
    "$SRC"/lpeg/*.c
    "$SRC"/luaprofiler/*.c
    "$SRC"/libtcod_import/*.c
    "$SRC"/expat/*.c
    "$SRC"/lxp/*.c
    "$SRC"/luamd5/*.c
    "$SRC"/lzlib/*.c
    "$SRC"/luabitop/*.c
    "$SRC"/bzip2/*.c
    "$SRC"/utf8proc/utf8proc.c
)

OBJS=()
PIDS=()
for f in "${SUB_SRCS[@]}"; do
    [ -f "$f" ] || continue
    rel="${f#$SRC/}"
    o="$OBJ/sub/${rel%.c}.o"
    OBJS+=("$o")
    compile_c "$f" "$o" &
    PIDS+=($!)
    if [ "${#PIDS[@]}" -ge "$JOBS" ]; then
        wait "${PIDS[0]}"
        PIDS=("${PIDS[@]:1}")
    fi
done
for pid in "${PIDS[@]}"; do wait "$pid"; done

# wfc (C++)
for f in "$SRC"/wfc/*.cpp; do
    [ -f "$f" ] || continue
    rel="${f#$SRC/}"
    o="$OBJ/sub/${rel%.cpp}.o"
    OBJS+=("$o")
    compile_cxx "$f" "$o"
done

# Compat shims (GLU stub, SDL2-Audio OpenAL, FreeType2 SDL2_ttf)
compile_c "$BUILD/glu_stub.c" "$OBJ/compat/glu_stub.o"
compile_c "$PORTLIBS_AND/alcompat/alcompat.c" "$OBJ/compat/alcompat.o"
compile_c "$PORTLIBS_AND/sdl2_ttf/sdl2_ttf.c" "$OBJ/compat/sdl2_ttf.o"
OBJS+=("$OBJ/compat/glu_stub.o" "$OBJ/compat/alcompat.o" "$OBJ/compat/sdl2_ttf.o")

echo "=== Compiling T-Engine4 core C files (Linux x86_64) ==="
PIDS=()
for f in "$SRC"/*.c; do
    [ -f "$f" ] || continue
    base="$(basename "$f")"
    case "$base" in
        discord-te4.c|switch_input.c|android_input.c) continue ;;
    esac
    o="$OBJ/core/${base%.c}.o"
    OBJS+=("$o")
    compile_c "$f" "$o" &
    PIDS+=($!)
    if [ "${#PIDS[@]}" -ge "$JOBS" ]; then
        wait "${PIDS[0]}"
        PIDS=("${PIDS[@]:1}")
    fi
done
for pid in "${PIDS[@]}"; do wait "$pid"; done

BIN="$BUILD/t-engine"
echo "=== Linking $BIN ==="
g++ "${OBJS[@]}" "$LJ_LIB" $PKG_LIBS -lz -lm -ldl -lpthread -Wl,-E -o "$BIN"
strip --strip-unneeded "$BIN"
ls -lh "$BIN"

APPDIR="$BUILD/AppDir"
OUT_APPIMAGE="$REL_DIR/tome4-1.7.6-mod${VERSION}-x86_64.AppImage"
RUNTIME="$PORTLIBS_LNX/appimage-runtime-x86_64"

if [ ! -f "$RUNTIME" ]; then
    echo "ERROR: Missing AppImage runtime at $RUNTIME" >&2
    exit 1
fi

echo "=== Staging Linux x86_64 AppDir -> $APPDIR ==="
rm -rf "$APPDIR" "$OUT_APPIMAGE" "$BUILD/tome4.squashfs"
mkdir -p "$APPDIR/lib" "$APPDIR/bootstrap" "$APPDIR/game"
cp -p "$BIN" "$APPDIR/t-engine"

# Bundle non-core shared libraries (AppImage-style: keep glibc/libGL/libX11/libstdc++/libgcc_s from host)
BUNDLE_LIBS=(
    libSDL2-2.0.so.0
    libSDL2_image-2.0.so.0
    libfreetype.so.6
    libpng16.so.16
    libvorbisfile.so.3
    libvorbis.so.0
    libvorbisenc.so.2
    libogg.so.0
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
    libpath="$(ldd "$APPDIR/t-engine" | awk -v n="$libname" '$1 == n && $3 ~ /^\// { print $3; exit }')"
    if [ -n "$libpath" ] && [ -f "$libpath" ]; then
        cp -L "$libpath" "$APPDIR/lib/$libname"
    fi
done

# Stage bootstrap + game assets + all 3 DLCs + latest tome-chaos-world.teaa
cp -f "$SCRIPT_DIR/src/bootstrap/boot.lua" "$APPDIR/bootstrap/boot.lua"
rsync -a --delete \
    --exclude='modules/example/' \
    --exclude='modules/example_realtime/' \
    --exclude='addons/tome-remote-designer.teaa' \
    "$SCRIPT_DIR/orig/win-1.7.6/t-engine4-windows-1.7.6/game/" "$APPDIR/game/"

if [ -d "$SCRIPT_DIR/mods" ]; then
    for mod_dir in "$SCRIPT_DIR"/mods/*/; do
        [ -f "$mod_dir/init.lua" ] || continue
        mod_name="$(basename "$mod_dir")"
        rm -f "$APPDIR/game/addons/${mod_name}.teaa"
        echo "  Packing addon: ${mod_name}.teaa"
        (cd "$mod_dir" && zip -q -r "$APPDIR/game/addons/${mod_name}.teaa" .)
    done
fi

# AppImage metadata: desktop file, custom icon, and AppRun entrypoint
if [ -f "$SCRIPT_DIR/android/res/mipmap-xxxhdpi/ic_launcher.png" ]; then
    cp -f "$SCRIPT_DIR/android/res/mipmap-xxxhdpi/ic_launcher.png" "$APPDIR/tome4.png"
    ln -sf tome4.png "$APPDIR/.DirIcon"
fi

cat > "$APPDIR/tome4.desktop" << 'EOF'
[Desktop Entry]
Type=Application
Name=Tales of Maj'Eyal 4
Comment=Tales of Maj'Eyal 1.7.6 with Procedural World of Eyal
Exec=AppRun
Icon=tome4
Categories=Game;RolePlaying;
Terminal=false
EOF

cat > "$APPDIR/AppRun" << 'EOF'
#!/usr/bin/env bash
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
export LD_LIBRARY_PATH="$HERE/lib${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
export SDL_VIDEODRIVER="${SDL_VIDEODRIVER:-x11}"
cd "$HERE"
exec "$HERE/t-engine" --no-web --no-steam "$@"
EOF
chmod +x "$APPDIR/AppRun" "$APPDIR/t-engine"

echo "=== Building SquashFS & Type-2 AppImage -> $OUT_APPIMAGE ==="
mksquashfs "$APPDIR" "$BUILD/tome4.squashfs" -root-owned -noappend -comp gzip -Xcompression-level 1 -no-progress >/dev/null
cat "$RUNTIME" "$BUILD/tome4.squashfs" > "$OUT_APPIMAGE"
chmod +x "$OUT_APPIMAGE"
rm -rf "$APPDIR" "$BUILD/tome4.squashfs"

echo "=== Built portable Linux x86_64 AppImage ==="
ls -lh "$OUT_APPIMAGE"
