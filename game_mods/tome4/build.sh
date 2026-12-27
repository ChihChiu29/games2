#!/usr/bin/env bash
set -euo pipefail

# Build Tales of Maj'Eyal 4 (T-Engine4 1.7.6) for Nintendo Switch (.xci)
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$ROOT_DIR/../.." && pwd)"
if [ -d "$REPO_ROOT/game_mods/dcss/tools/devkitpro" ]; then
    DKP="${DEVKITPRO:-$REPO_ROOT/game_mods/dcss/tools/devkitpro}"
else
    DKP="${DEVKITPRO:-$REPO_ROOT/dcss/tools/devkitpro}"
fi
PORTLIBS_SW="$REPO_ROOT/portlibs/switch"
SRC="$ROOT_DIR/src/src"
BUILD="$ROOT_DIR/build-switch"
OBJ="$BUILD/obj"
REL_DIR="$ROOT_DIR/release"
VERSION="$(tr -d '[:space:]' < "$ROOT_DIR/VERSION")"
JOBS="${JOBS:-$(nproc)}"

export DEVKITPRO="$DKP"
CC="$DKP/devkitA64/bin/aarch64-none-elf-gcc"
CXX="$DKP/devkitA64/bin/aarch64-none-elf-g++"
AR="$DKP/devkitA64/bin/aarch64-none-elf-ar"

# Ensure portlibs are built
if [ ! -f "$PORTLIBS_SW/luajit/lib/libluajit.a" ]; then
    "$PORTLIBS_SW/build-luajit.sh"
fi
if [ ! -f "$PORTLIBS_SW/glcompat/lib/libglcompat.a" ]; then
    "$PORTLIBS_SW/build-glcompat.sh"
fi

mkdir -p "$OBJ" "$REL_DIR"

ARCH_FLAGS="-march=armv8-a+crc+crypto -mtune=cortex-a57 -mtp=soft -fPIE"
COMMON_DEFS="-D__SWITCH__ -DGLEW_STATIC -DTE4CORE_VERSION=17 -DTENGINE_HOME_PATH=\".t-engine\" -DPHYSFS_SUPPORTS_ZIP -DHAVE_MEMMOVE -DNDEBUG=1 -D_DEFAULT_VIDEOMODE_FLAGS_=0 -DluaL_reg=luaL_Reg -DLUAJIT_DISABLE_JIT -DLJ_TARGET_CONSOLE=1 -DLUAJIT_NO_UNWIND -DLUAJIT_SECURITY_PRNG=0 -DLUAJIT_USE_SYSMALLOC"
COMMON_INC="-I$SRC -I$SRC/luasocket -I$SRC/fov -I$SRC/expat -I$SRC/lxp -I$SRC/libtcod_import -I$SRC/physfs -I$SRC/zlib -I$SRC/bzip2 -I$PORTLIBS_SW/luajit/include -I$PORTLIBS_SW/luajit-src/src -I$PORTLIBS_SW/glcompat/include -isystem $DKP/libnx/include -isystem $DKP/portlibs/switch/include -isystem $DKP/portlibs/switch/include/SDL2 -isystem $DKP/portlibs/switch/include/freetype2 -isystem $DKP/portlibs/switch/include/AL"

CFLAGS="-O2 -std=gnu11 -fgnu89-inline $ARCH_FLAGS $COMMON_DEFS $COMMON_INC -Wno-deprecated-declarations -Wno-implicit-function-declaration -Wno-incompatible-pointer-types -Wno-int-conversion"
CXXFLAGS="-O2 -std=gnu++11 $ARCH_FLAGS $COMMON_DEFS $COMMON_INC"

compile_c() {
    local src="$1"
    local out="$2"
    if [ ! -f "$out" ] || [ "$src" -nt "$out" ]; then
        mkdir -p "$(dirname "$out")"
        echo "CC  $(basename "$src")"
        "$CC" $CFLAGS -c "$src" -o "$out"
    fi
}

compile_cxx() {
    local src="$1"
    local out="$2"
    if [ ! -f "$out" ] || [ "$src" -nt "$out" ]; then
        mkdir -p "$(dirname "$out")"
        echo "CXX $(basename "$src")"
        "$CXX" $CXXFLAGS -c "$src" -o "$out"
    fi
}

echo "=== Compiling T-Engine4 sub-libraries ==="
SUB_SRCS=(
    # physfs + zlib
    "$SRC"/physfs/*.c
    "$SRC"/physfs/archivers/*.c
    "$SRC"/physfs/platform/unix.c
    "$SRC"/physfs/platform/posix.c
    "$SRC"/zlib/*.c
    # luasocket (unix) — auxiliar.c is already in core src/auxiliar.c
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
    # fov, lpeg, luaprofiler, tcod, expat, lxp, luamd5, lzlib, luabitop, bzip2, utf8proc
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

echo "=== Compiling T-Engine4 core C files ==="
PIDS=()
for f in "$SRC"/*.c; do
    [ -f "$f" ] || continue
    base="$(basename "$f")"
    case "$base" in
        discord-te4.c) continue ;;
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

ELF="$BUILD/t-engine.elf"
echo "=== Linking $ELF ==="
"$CXX" $ARCH_FLAGS -specs="$DKP/libnx/switch.specs" \
    "${OBJS[@]}" \
    -L"$PORTLIBS_SW/luajit/lib" \
    -L"$PORTLIBS_SW/glcompat/lib" \
    -L"$DKP/portlibs/switch/lib" \
    -L"$DKP/libnx/lib" \
    -lluajit -lglcompat \
    -lSDL2_ttf -lSDL2_image -lSDL2 \
    -lfreetype -lharfbuzz -lbz2 -lpng16 -ljpeg -lwebp \
    -lopenal -lvorbisfile -lvorbis -logg \
    -lGLESv1_CM -lEGL -lglapi -ldrm_nouveau \
    -lz -lnx -lm -lpthread \
    -o "$ELF"

echo "=== Successfully linked $ELF ==="
ls -lh "$ELF"

ROMFS_DIR="$BUILD/romfs"
ORIG_GAME="$ROOT_DIR/orig/win-1.7.6/t-engine4-windows-1.7.6/game"
echo "=== Staging Switch RomFS ==="
mkdir -p "$ROMFS_DIR/bootstrap" "$ROMFS_DIR/game"
cp -f "$ROOT_DIR/src/bootstrap/boot.lua" "$ROMFS_DIR/bootstrap/boot.lua"
rsync -a --delete \
    --exclude='modules/example/' \
    --exclude='modules/example_realtime/' \
    --exclude='addons/tome-remote-designer.teaa' \
    "$ORIG_GAME/" "$ROMFS_DIR/game/"

# Package custom Lua addons from tome4/mods/ into romfs/game/addons/*.teaa
if [ -d "$ROOT_DIR/mods" ]; then
    for mod_dir in "$ROOT_DIR"/mods/*/; do
        [ -f "$mod_dir/init.lua" ] || continue
        mod_name="$(basename "$mod_dir")"
        echo "  Packing addon: ${mod_name}.teaa"
        (cd "$mod_dir" && zip -q -r "$ROMFS_DIR/game/addons/${mod_name}.teaa" .)
    done
fi

OUT_XCI="$REL_DIR/tome4-1.7.6-mod${VERSION}-switch.xci"
echo "=== Packaging Switch XCI -> $OUT_XCI ==="
python3 "$PORTLIBS_SW/pack-switch-xci.py" \
    --elf "$ELF" \
    --romfs-dir "$ROMFS_DIR" \
    --title "Tales of Maj'Eyal 1.7.6" \
    --title-id "0x0100704E00176000" \
    --author "ToME4 Switch" \
    --version "1.7.6-mod${VERSION}" \
    --dkp-bin "$DKP/tools/bin" \
    --out "$OUT_XCI"

