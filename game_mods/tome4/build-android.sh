#!/usr/bin/env bash
set -euo pipefail

# Build Tales of Maj'Eyal 4 (T-Engine4 1.7.6) for Android (arm64-v8a APK)
# Output: game_mods/tome4/release/tome4-1.7.6-mod<VERSION>-android.apk

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
PORTLIBS_AND="$REPO_ROOT/portlibs/android"

VERSION="$(tr -d '[:space:]' < "$SCRIPT_DIR/VERSION")"
SRC="$SCRIPT_DIR/src/src"
BUILD="$SCRIPT_DIR/build-android"
OBJ="$BUILD/obj"
STAGE="$BUILD/apk_stage"
REL="$SCRIPT_DIR/release"

JAVA_HOME="${JAVA_HOME:-/home/chih/.jdks/jdk-21.0.13.1+2}"
export PATH="$JAVA_HOME/bin:$PATH"
ANDROID_SDK="${ANDROID_SDK:-/home/chih/Android/Sdk}"
NDK="${ANDROID_NDK:-$ANDROID_SDK/ndk/28.2.13676358}"
BUILD_TOOLS="$ANDROID_SDK/build-tools/35.0.0"
PLATFORM_JAR="$ANDROID_SDK/platforms/android-35/android.jar"

TOOLCHAIN="$NDK/toolchains/llvm/prebuilt/linux-x86_64/bin"
API=26
CC="$TOOLCHAIN/aarch64-linux-android${API}-clang"
CXX="$TOOLCHAIN/aarch64-linux-android${API}-clang++"
STRIP="$TOOLCHAIN/llvm-strip"
NM="$TOOLCHAIN/llvm-nm"
READELF="$TOOLCHAIN/llvm-readelf"

JOBS="$(nproc 2>/dev/null || echo 4)"

# 1. Ensure Android arm64-v8a portlibs exist
if [ ! -f "$PORTLIBS_AND/luajit/lib/libluajit.a" ] || \
   [ ! -f "$PORTLIBS_AND/glcompat/lib/libglcompat.a" ] || \
   [ ! -f "$PORTLIBS_AND/vorbis/lib/libvorbisfile.a" ] || \
   [ ! -f "$PORTLIBS_AND/alcompat/lib/libopenal.a" ] || \
   [ ! -f "$PORTLIBS_AND/sdl2_ttf/lib/libSDL2_ttf.a" ] || \
   [ ! -f "$PORTLIBS_AND/png/lib/libpng.a" ]; then
    bash "$PORTLIBS_AND/build-all.sh"
fi

mkdir -p "$OBJ/sub" "$OBJ/core" "$REL"

COMMON_DEFS="-D__ANDROID__ -DTE4CORE_VERSION=17 -DTENGINE_HOME_PATH=\".t-engine\" -DGLEW_STATIC -DPHYSFS_NO_CDROM_SUPPORT -DPHYSFS_SUPPORTS_ZIP=1 -DTOME4_VERSION_STR=\"$VERSION\""
COMMON_INC="-I$SRC -I$SRC/luasocket -I$SRC/fov -I$SRC/expat -I$SRC/lxp -I$SRC/libtcod_import -I$SRC/physfs -I$SRC/zlib -I$SRC/bzip2 -I$PORTLIBS_AND/luajit/include -I$REPO_ROOT/portlibs/switch/luajit-src/src -I$PORTLIBS_AND/glcompat/include -I$PORTLIBS_AND/sdl2/include/SDL2 -I$PORTLIBS_AND/sdl2_ttf/include -I$PORTLIBS_AND/vorbis/include -I$PORTLIBS_AND/alcompat/include -I$PORTLIBS_AND/png/include -I$PORTLIBS_AND/sdl2/include/freetype2"
CFLAGS="-O2 -fPIC -std=gnu11 -fgnu89-inline -DHAVE_MEMMOVE -Wno-unused-variable -Wno-unused-function -Wno-pointer-sign -Wno-format -Wno-implicit-function-declaration -Wno-incompatible-pointer-types -Wno-int-conversion -DluaL_reg=luaL_Reg $COMMON_DEFS $COMMON_INC"
CXXFLAGS="-O2 -fPIC -std=gnu++11 $COMMON_DEFS $COMMON_INC"

compile_c() {
    local src="$1"
    local obj="$2"
    mkdir -p "$(dirname "$obj")"
    if [ ! -f "$obj" ] || [ "$src" -nt "$obj" ]; then
        echo "CC  $(basename "$src")"
        "$CC" $CFLAGS -c "$src" -o "$obj"
    fi
}

compile_cxx() {
    local src="$1"
    local obj="$2"
    mkdir -p "$(dirname "$obj")"
    if [ ! -f "$obj" ] || [ "$src" -nt "$obj" ]; then
        echo "CXX $(basename "$src")"
        "$CXX" $CXXFLAGS -c "$src" -o "$obj"
    fi
}

echo "=== Compiling T-Engine4 sub-libraries (Android arm64-v8a) ==="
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

for f in "$SRC"/wfc/*.cpp; do
    [ -f "$f" ] || continue
    rel="${f#$SRC/}"
    o="$OBJ/sub/${rel%.cpp}.o"
    OBJS+=("$o")
    compile_cxx "$f" "$o"
done

echo "=== Compiling T-Engine4 core C files (Android arm64-v8a) ==="
PIDS=()
for f in "$SRC"/*.c; do
    [ -f "$f" ] || continue
    base="$(basename "$f")"
    case "$base" in
        discord-te4.c|switch_input.c) continue ;;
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

echo "=== Linking $BUILD/libmain.so ==="
"$CXX" -shared -fPIC \
    "${OBJS[@]}" \
    -L"$PORTLIBS_AND/luajit/lib" \
    -L"$PORTLIBS_AND/glcompat/lib" \
    -L"$PORTLIBS_AND/sdl2_ttf/lib" \
    -L"$PORTLIBS_AND/vorbis/lib" \
    -L"$PORTLIBS_AND/alcompat/lib" \
    -L"$PORTLIBS_AND/png/lib" \
    -L"$PORTLIBS_AND/sdl2/lib" \
    -Wl,--allow-multiple-definition \
    -Wl,--no-undefined \
    -lluajit \
    -lglcompat \
    -lSDL2_ttf \
    -lfreetype \
    -lpng \
    -lopenal \
    -lvorbisfile -lvorbis -logg \
    -lSDL2_image -lSDL2 -lzlib \
    -lEGL -landroid -llog -ldl -lm -lc++_shared \
    -o "$BUILD/libmain.so"

"$STRIP" --strip-unneeded "$BUILD/libmain.so"
echo "=== Verified libmain.so exports & dependencies ==="
"$NM" -D "$BUILD/libmain.so" | grep " SDL_main$" || { echo "ERROR: SDL_main not exported!"; exit 1; }
"$READELF" -d "$BUILD/libmain.so" | grep NEEDED
ls -lh "$BUILD/libmain.so"

echo "=== Compiling Java sources -> classes.dex ==="
JAVA_BUILD="$BUILD/java_build"
rm -rf "$JAVA_BUILD"
mkdir -p "$JAVA_BUILD/src/org/libsdl/app" "$JAVA_BUILD/src/org/te4/tome4" "$JAVA_BUILD/classes" "$JAVA_BUILD/dex"

# Copy vanilla SDL 2.0.7 Java glue from portlibs/android + our ToME4Activity
SDL_JAVA_DIR="$PORTLIBS_AND/sdl2/java/org/libsdl/app"
cp -f "$SDL_JAVA_DIR/SDL.java" "$SDL_JAVA_DIR/SDLActivity.java" \
      "$SDL_JAVA_DIR/SDLAudioManager.java" "$SDL_JAVA_DIR/SDLControllerManager.java" \
      "$JAVA_BUILD/src/org/libsdl/app/"
sed "s/\.extracted_v0\.[0-9]*/.extracted_v${VERSION}/g" \
    "$SCRIPT_DIR/android/java/org/te4/tome4/ToME4Activity.java" \
    > "$JAVA_BUILD/src/org/te4/tome4/ToME4Activity.java"

"$JAVA_HOME/bin/javac" --release 11 \
    -cp "$PLATFORM_JAR" \
    -d "$JAVA_BUILD/classes" \
    "$JAVA_BUILD/src/org/libsdl/app/"*.java \
    "$JAVA_BUILD/src/org/te4/tome4/ToME4Activity.java"

"$BUILD_TOOLS/d8" --min-api "$API" --lib "$PLATFORM_JAR" \
    --output "$JAVA_BUILD/dex" \
    $(find "$JAVA_BUILD/classes" -name "*.class")

echo "=== Staging APK (libs + dex + uncompressed game assets) ==="
rm -rf "$STAGE"
mkdir -p "$STAGE/lib/arm64-v8a" "$STAGE/assets/bootstrap" "$STAGE/assets/game"

cp -f "$PORTLIBS_AND/sdl2/lib/libc++_shared.so" "$STAGE/lib/arm64-v8a/"
cp -f "$PORTLIBS_AND/sdl2/lib/libzlib.so"       "$STAGE/lib/arm64-v8a/"
cp -f "$PORTLIBS_AND/sdl2/lib/libSDL2.so"       "$STAGE/lib/arm64-v8a/"
cp -f "$PORTLIBS_AND/sdl2/lib/libSDL2_image.so" "$STAGE/lib/arm64-v8a/"
cp -f "$BUILD/libmain.so"                        "$STAGE/lib/arm64-v8a/"
cp -f "$JAVA_BUILD/dex/classes.dex"              "$STAGE/classes.dex"

# Stage game assets (reuse Switch RomFS staging logic + pack tome-chaos-world.teaa)
cp -f "$SCRIPT_DIR/src/bootstrap/boot.lua" "$STAGE/assets/bootstrap/boot.lua"
rsync -a --delete "$SCRIPT_DIR/orig/win-1.7.6/t-engine4-windows-1.7.6/game/" "$STAGE/assets/game/"
if [ -d "$SCRIPT_DIR/mods/tome-chaos-world" ]; then
    echo "  Packing addon: tome-chaos-world.teaa"
    (cd "$SCRIPT_DIR/mods/tome-chaos-world" && zip -q -0 -r "$STAGE/assets/game/addons/tome-chaos-world.teaa" .)
fi

# Update versionName / versionCode in manifest copy
MANIFEST="$BUILD/AndroidManifest.xml"
VCODE="$(echo "$VERSION" | awk -F. '{printf "%d", $1*100 + $2}')"
sed -e "s/android:versionCode=\"[^\"]*\"/android:versionCode=\"$VCODE\"/" \
    -e "s/android:versionName=\"[^\"]*\"/android:versionName=\"1.7.6-mod$VERSION\"/" \
    "$SCRIPT_DIR/android/AndroidManifest.xml" > "$MANIFEST"

echo "=== Linking APK with aapt2 ==="
UNALIGNED_APK="$BUILD/tome4-unaligned.apk"
ALIGNED_APK="$BUILD/tome4-aligned.apk"
FINAL_APK="$REL/tome4-1.7.6-mod${VERSION}-android.apk"
RES_ZIP="$BUILD/res.zip"

rm -f "$UNALIGNED_APK" "$ALIGNED_APK" "$FINAL_APK" "$RES_ZIP"
if [ -d "$SCRIPT_DIR/android/res" ]; then
    "$BUILD_TOOLS/aapt2" compile --dir "$SCRIPT_DIR/android/res" -o "$RES_ZIP"
    "$BUILD_TOOLS/aapt2" link \
        -I "$PLATFORM_JAR" \
        --manifest "$MANIFEST" \
        -o "$UNALIGNED_APK" \
        "$RES_ZIP"
else
    "$BUILD_TOOLS/aapt2" link \
        -I "$PLATFORM_JAR" \
        --manifest "$MANIFEST" \
        -o "$UNALIGNED_APK"
fi

# Add classes.dex, native .so libs, and uncompressed game assets into the APK
(cd "$STAGE" && zip -q -0 -r "$UNALIGNED_APK" classes.dex lib/ assets/)

echo "=== Aligning & signing APK ==="
"$BUILD_TOOLS/zipalign" -f -p 4 "$UNALIGNED_APK" "$ALIGNED_APK"

KEYSTORE="$SCRIPT_DIR/tome4-android.keystore"
if [ ! -f "$KEYSTORE" ]; then
    "$JAVA_HOME/bin/keytool" -genkeypair -v \
        -keystore "$KEYSTORE" \
        -alias tome4 \
        -keyalg RSA -keysize 2048 -validity 10000 \
        -storepass tome4mod -keypass tome4mod \
        -dname "CN=ToME4 Android Mod, O=ToME4, C=US"
fi

"$BUILD_TOOLS/apksigner" sign \
    --ks "$KEYSTORE" \
    --ks-key-alias tome4 \
    --ks-pass pass:tome4mod \
    --key-pass pass:tome4mod \
    --out "$FINAL_APK" \
    "$ALIGNED_APK"

echo "=== Verifying APK ==="
"$BUILD_TOOLS/zipalign" -c -p 4 "$FINAL_APK"
"$BUILD_TOOLS/apksigner" verify --verbose "$FINAL_APK"
ls -lh "$FINAL_APK"
