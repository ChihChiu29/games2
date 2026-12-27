#!/usr/bin/env bash
set -euo pipefail

# Build & stage shared Android arm64-v8a portlibs for ToME4 (and future games)
# Outputs into portlibs/android/{luajit,glcompat,vorbis,alcompat,sdl2_ttf,sdl2}/

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"

NDK="${ANDROID_NDK:-/home/chih/Android/Sdk/ndk/28.2.13676358}"
TOOLCHAIN="$NDK/toolchains/llvm/prebuilt/linux-x86_64/bin"
API=26
CC="$TOOLCHAIN/aarch64-linux-android${API}-clang"
AR="$TOOLCHAIN/llvm-ar"
RANLIB="$TOOLCHAIN/llvm-ranlib"

DCSS_CONTRIB="$REPO_ROOT/dcss/src/crawl-ref/source/contrib"
DCSS_ANDROID_LIBS="$REPO_ROOT/dcss/tools/build-android/crawl-ref/source/android-project/app/build/intermediates/merged_native_libs/release/mergeReleaseNativeLibs/out/lib/arm64-v8a"
DCSS_ANDROID_OBJ="$REPO_ROOT/dcss/tools/build-android/crawl-ref/source/android-project/app/build/intermediates/cxx/Release/4w2a5z47/obj/local/arm64-v8a"

JOBS="$(nproc 2>/dev/null || echo 4)"

echo "=== [1/6] Staging prebuilt arm64-v8a SDL2 / SDL2_image / FreeType / zlib ==="
mkdir -p "$SCRIPT_DIR/sdl2/lib" "$SCRIPT_DIR/sdl2/include/SDL2" "$SCRIPT_DIR/sdl2/include/freetype2"
cp -f "$DCSS_ANDROID_LIBS/libSDL2.so"       "$SCRIPT_DIR/sdl2/lib/"
cp -f "$DCSS_ANDROID_LIBS/libSDL2_image.so" "$SCRIPT_DIR/sdl2/lib/"
cp -f "$DCSS_ANDROID_LIBS/libzlib.so"       "$SCRIPT_DIR/sdl2/lib/"
cp -f "$DCSS_ANDROID_LIBS/libc++_shared.so" "$SCRIPT_DIR/sdl2/lib/"
cp -f "$DCSS_ANDROID_OBJ/libfreetype.a"     "$SCRIPT_DIR/sdl2/lib/"
cp -rf "$DCSS_CONTRIB/sdl2/include/"*.h     "$SCRIPT_DIR/sdl2/include/SDL2/"
cp -f  "$DCSS_CONTRIB/sdl2-image/SDL_image.h" "$SCRIPT_DIR/sdl2/include/SDL2/"
cp -rf "$DCSS_CONTRIB/freetype/include/"*   "$SCRIPT_DIR/sdl2/include/freetype2/"

echo "=== [2/6] Building LuaJIT 2.1 (arm64-v8a, LJ_HASJIT=0) ==="
LUAJIT_SRC="$REPO_ROOT/portlibs/switch/luajit-src"
LUAJIT_OUT="$SCRIPT_DIR/luajit"
if [ ! -f "$LUAJIT_OUT/lib/libluajit.a" ]; then
    rm -rf "$SCRIPT_DIR/luajit-build"
    cp -a "$LUAJIT_SRC" "$SCRIPT_DIR/luajit-build"
    make -C "$SCRIPT_DIR/luajit-build/src" clean || true
    make -C "$SCRIPT_DIR/luajit-build/src" -j"$JOBS" \
        HOST_CC="gcc" \
        STATIC_CC="$CC -fPIC" \
        DYNAMIC_CC="$CC -fPIC" \
        TARGET_LD="$CC" \
        TARGET_AR="$AR rcus" \
        TARGET_STRIP="$TOOLCHAIN/llvm-strip" \
        TARGET_SYS="Linux" \
        BUILDMODE="static" \
        TARGET_CFLAGS="-O2 -fPIC -D__ANDROID__ -DLUAJIT_DISABLE_JIT" \
        XCFLAGS="-DLUAJIT_DISABLE_JIT" \
        Q= \
        libluajit.a
    mkdir -p "$LUAJIT_OUT/lib" "$LUAJIT_OUT/include"
    cp -f "$SCRIPT_DIR/luajit-build/src/libluajit.a" "$LUAJIT_OUT/lib/"
    cp -f "$SCRIPT_DIR/luajit-build/src/"{lua.h,luaconf.h,lualib.h,lauxlib.h,luajit.h,lua.hpp} "$LUAJIT_OUT/include/"
    rm -rf "$SCRIPT_DIR/luajit-build"
fi

echo "=== [3/6] Building glcompat (GLESv1_CM bridge for arm64-v8a) ==="
GL_DIR="$SCRIPT_DIR/glcompat"
mkdir -p "$GL_DIR/lib" "$GL_DIR/include/GL"
cp -f "$REPO_ROOT/portlibs/switch/glcompat/include/switch_glcompat.h" "$GL_DIR/include/"
cp -f "$REPO_ROOT/portlibs/switch/glcompat/include/GL/glu.h" "$GL_DIR/include/GL/"
"$CC" -O2 -fPIC -D__ANDROID__ -I"$GL_DIR/include" \
    -c "$GL_DIR/android_glcompat.c" -o "$GL_DIR/android_glcompat.o"
"$AR" rcs "$GL_DIR/lib/libglcompat.a" "$GL_DIR/android_glcompat.o"
rm -f "$GL_DIR/android_glcompat.o"

echo "=== [4/6] Building libogg + libvorbis + libvorbisfile (arm64-v8a) ==="
VORB_OUT="$SCRIPT_DIR/vorbis"
if [ ! -f "$VORB_OUT/lib/libvorbisfile.a" ]; then
    OGG_SRC="$DCSS_CONTRIB/sdl2-mixer/external/libogg-1.3.1"
    VORB_SRC="$DCSS_CONTRIB/sdl2-mixer/external/libvorbis-1.3.3"
    mkdir -p "$VORB_OUT/lib" "$VORB_OUT/include/ogg" "$VORB_OUT/include/vorbis" "$VORB_OUT/obj"

    # Generate ogg/config_types.h for arm64-v8a
    cat > "$VORB_OUT/include/ogg/config_types.h" << 'EOF'
#ifndef __CONFIG_TYPES_H__
#define __CONFIG_TYPES_H__
#include <stdint.h>
typedef int16_t  ogg_int16_t;
typedef uint16_t ogg_uint16_t;
typedef int32_t  ogg_int32_t;
typedef uint32_t ogg_uint32_t;
typedef int64_t  ogg_int64_t;
#endif
EOF
    cp -f "$OGG_SRC/include/ogg/ogg.h" "$OGG_SRC/include/ogg/os_types.h" "$VORB_OUT/include/ogg/"
    cp -f "$VORB_SRC/include/vorbis/"*.h "$VORB_OUT/include/vorbis/"

    for f in framing.c bitwise.c; do
        "$CC" -O2 -fPIC -I"$VORB_OUT/include" -c "$OGG_SRC/src/$f" -o "$VORB_OUT/obj/ogg_${f%.c}.o"
    done
    "$AR" rcs "$VORB_OUT/lib/libogg.a" "$VORB_OUT/obj/ogg_"*.o

    VORB_SRCS=(
        mdct.c smallft.c block.c envelope.c window.c lsp.c lpc.c analysis.c
        synthesis.c psy.c info.c floor1.c floor0.c res0.c mapping0.c registry.c
        codebook.c sharedbook.c lookup.c bitrate.c
    )
    for f in "${VORB_SRCS[@]}"; do
        "$CC" -O2 -fPIC -I"$VORB_OUT/include" -I"$VORB_SRC/lib" \
            -c "$VORB_SRC/lib/$f" -o "$VORB_OUT/obj/vorb_${f%.c}.o" &
    done
    wait
    "$AR" rcs "$VORB_OUT/lib/libvorbis.a" "$VORB_OUT/obj/vorb_"*.o

    "$CC" -O2 -fPIC -I"$VORB_OUT/include" -I"$VORB_SRC/lib" \
        -c "$VORB_SRC/lib/vorbisfile.c" -o "$VORB_OUT/obj/vorbisfile.o"
    "$AR" rcs "$VORB_OUT/lib/libvorbisfile.a" "$VORB_OUT/obj/vorbisfile.o"
    rm -rf "$VORB_OUT/obj"
fi

echo "=== [5/6] Building alcompat (OpenAL-over-SDL2-Audio for arm64-v8a) ==="
AL_DIR="$SCRIPT_DIR/alcompat"
mkdir -p "$AL_DIR/lib"
"$CC" -O2 -fPIC -I"$AL_DIR/include" -I"$SCRIPT_DIR/sdl2/include/SDL2" \
    -c "$AL_DIR/alcompat.c" -o "$AL_DIR/alcompat.o"
"$AR" rcs "$AL_DIR/lib/libopenal.a" "$AL_DIR/alcompat.o"
rm -f "$AL_DIR/alcompat.o"

echo "=== [6/7] Building sdl2_ttf (FreeType2-backed for arm64-v8a) ==="
TTF_DIR="$SCRIPT_DIR/sdl2_ttf"
mkdir -p "$TTF_DIR/lib"
"$CC" -O2 -fPIC -I"$TTF_DIR/include" -I"$SCRIPT_DIR/sdl2/include/SDL2" -I"$SCRIPT_DIR/sdl2/include/freetype2" \
    -c "$TTF_DIR/sdl2_ttf.c" -o "$TTF_DIR/sdl2_ttf.o"
"$AR" rcs "$TTF_DIR/lib/libSDL2_ttf.a" "$TTF_DIR/sdl2_ttf.o"
rm -f "$TTF_DIR/sdl2_ttf.o"

echo "=== [7/7] Building libpng (arm64-v8a) ==="
PNG_OUT="$SCRIPT_DIR/png"
if [ ! -f "$PNG_OUT/lib/libpng.a" ]; then
    PNG_SRC="$DCSS_CONTRIB/libpng"
    mkdir -p "$PNG_OUT/lib" "$PNG_OUT/include" "$PNG_OUT/obj"
    cp -f "$PNG_SRC/png.h" "$PNG_SRC/pngconf.h" "$PNG_SRC/pnglibconf.h" "$PNG_OUT/include/"
    PNG_SRCS=(
        png.c pngerror.c pngget.c pngmem.c pngpread.c pngread.c pngrio.c
        pngrtran.c pngrutil.c pngset.c pngtrans.c pngwio.c pngwrite.c
        pngwtran.c pngwutil.c
    )
    for f in "${PNG_SRCS[@]}"; do
        "$CC" -O2 -fPIC -DPNG_ARM_NEON_OPT=0 -I"$PNG_SRC" -I"$DCSS_CONTRIB/zlib" \
            -c "$PNG_SRC/$f" -o "$PNG_OUT/obj/${f%.c}.o" &
    done
    wait
    "$AR" rcs "$PNG_OUT/lib/libpng.a" "$PNG_OUT/obj/"*.o
    rm -rf "$PNG_OUT/obj"
fi

echo "=== All Android arm64-v8a portlibs built successfully! ==="
ls -lh "$SCRIPT_DIR"/*/lib/*
