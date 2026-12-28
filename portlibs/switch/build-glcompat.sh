#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
DKP="${DEVKITPRO:-$REPO_ROOT/game_mods/dcss/tools/devkitpro}"
GL_DIR="$SCRIPT_DIR/glcompat"

CC="$DKP/devkitA64/bin/aarch64-none-elf-gcc"
AR="$DKP/devkitA64/bin/aarch64-none-elf-ar"

ARCH_FLAGS="-march=armv8-a+crc+crypto -mtune=cortex-a57 -mtp=soft -fPIE -D__SWITCH__"
INC_FLAGS="-I$GL_DIR/include -isystem $DKP/libnx/include -isystem $DKP/portlibs/switch/include"

mkdir -p "$GL_DIR/lib"
"$CC" -O2 $ARCH_FLAGS $INC_FLAGS -c "$GL_DIR/switch_glcompat.c" -o "$GL_DIR/switch_glcompat.o"
"$AR" rcs "$GL_DIR/lib/libglcompat.a" "$GL_DIR/switch_glcompat.o"
rm -f "$GL_DIR/switch_glcompat.o"

echo "=== Installed Switch glcompat to $GL_DIR ==="
ls -lh "$GL_DIR/lib/libglcompat.a"
