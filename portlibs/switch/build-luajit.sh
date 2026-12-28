#!/usr/bin/env bash
set -euo pipefail

# Build LuaJIT 2.1 (interpreter-only, LJ_HASJIT=0) for Nintendo Switch (devkitA64)
# Outputs into portlibs/switch/luajit/{include,lib}/libluajit.a

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
DKP="${DEVKITPRO:-$REPO_ROOT/game_mods/dcss/tools/devkitpro}"
SRC_DIR="$SCRIPT_DIR/luajit-src"
OUT_DIR="$SCRIPT_DIR/luajit"

if [ ! -d "$SRC_DIR/src" ]; then
    echo "ERROR: $SRC_DIR/src not found. Clone LuaJIT v2.1 there first." >&2
    exit 1
fi

export PATH="$DKP/devkitA64/bin:$PATH"

ARCH_FLAGS="-march=armv8-a+crc+crypto -mtune=cortex-a57 -mtp=soft -fPIE -D__SWITCH__"
INC_FLAGS="-isystem $DKP/libnx/include -isystem $DKP/portlibs/switch/include"

echo "=== Building LuaJIT 2.1 (aarch64, LJ_HASJIT=0) for Nintendo Switch ==="
make -C "$SRC_DIR/src" clean || true
make -C "$SRC_DIR/src" -j"$(nproc)" \
    HOST_CC="gcc" \
    CROSS="aarch64-none-elf-" \
    TARGET_SYS="Other" \
    BUILDMODE="static" \
    TARGET_CFLAGS="$ARCH_FLAGS $INC_FLAGS -DLUAJIT_DISABLE_JIT -DLJ_TARGET_CONSOLE=1 -DLUAJIT_NO_UNWIND -DLUAJIT_SECURITY_PRNG=0 -DLUAJIT_USE_SYSMALLOC" \
    XCFLAGS="-DLUAJIT_DISABLE_JIT -DLUAJIT_SECURITY_PRNG=0 -DLUAJIT_USE_SYSMALLOC" \
    Q= \
    libluajit.a

mkdir -p "$OUT_DIR/include" "$OUT_DIR/lib"
cp -f "$SRC_DIR/src/libluajit.a" "$OUT_DIR/lib/libluajit.a"
cp -f "$SRC_DIR/src/"{lua.h,luaconf.h,lualib.h,lauxlib.h,luajit.h,lua.hpp} "$OUT_DIR/include/"

echo "=== Installed Switch LuaJIT to $OUT_DIR ==="
ls -lh "$OUT_DIR/lib/libluajit.a" "$OUT_DIR/include/"
