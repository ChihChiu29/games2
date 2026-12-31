#!/usr/bin/env bash
set -euo pipefail

# Reproducible multi-platform build script for 掼蛋 (Guandan)
# Targets: --linux, --windows, --android, --switch, or --all (default: --windows --android --switch)

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(git -C "$ROOT_DIR" rev-parse --show-toplevel 2>/dev/null || (cd "$ROOT_DIR/../../.." && pwd))"
VERSION="$(tr -d '[:space:]' < "$ROOT_DIR/VERSION")"
SRC_DIR="$ROOT_DIR/src"
BUILD_DIR="$ROOT_DIR/build"
REL_DIR="$ROOT_DIR/release"

PYTHON="${PYTHON:-/home/chih/Workspace/venv/bin/python3}"
[[ -x "$PYTHON" ]] || PYTHON="python3"

DCSS_ROOT="$REPO_ROOT/game_mods/dcss"
[[ -d "$DCSS_ROOT" ]] || DCSS_ROOT="$REPO_ROOT/dcss"

DKP="${DEVKITPRO:-$DCSS_ROOT/tools/devkitpro}"
PORTLIBS_SW="$REPO_ROOT/portlibs/switch"
PORTLIBS_AND="$REPO_ROOT/portlibs/android"
PORTLIBS_LINUX="$REPO_ROOT/portlibs/linux"
DCSS_CONTRIB="$DCSS_ROOT/src/crawl-ref/source/contrib"
DCSS_WIN_CONTRIB="$DCSS_ROOT/tools/build-windows/crawl-ref/source/contrib"
MINGW_BIN="$(ls -d "$DCSS_ROOT/tools"/llvm-mingw-*/bin 2>/dev/null | head -n1 || true)"

JAVA_HOME="${JAVA_HOME:-/home/chih/.jdks/jdk-21.0.13.1+2}"
ANDROID_SDK="${ANDROID_SDK:-/home/chih/Android/Sdk}"
ANDROID_NDK="${ANDROID_NDK:-$ANDROID_SDK/ndk/28.2.13676358}"
BUILD_TOOLS="$ANDROID_SDK/build-tools/35.0.0"
PLATFORM_JAR="$ANDROID_SDK/platforms/android-35/android.jar"

SRCS=(
    "$SRC_DIR/cards.cpp"
    "$SRC_DIR/danlm.cpp"
    "$SRC_DIR/ai.cpp"
    "$SRC_DIR/engine.cpp"
    "$SRC_DIR/audio.cpp"
    "$SRC_DIR/font.cpp"
    "$SRC_DIR/ui.cpp"
    "$SRC_DIR/main.cpp"
)

BUILD_LINUX=0
BUILD_WIN=0
BUILD_ANDROID=0
BUILD_SWITCH=0

if [ $# -eq 0 ]; then
    BUILD_WIN=1
    BUILD_ANDROID=1
    BUILD_SWITCH=1
else
    for arg in "$@"; do
        case "$arg" in
            --linux)   BUILD_LINUX=1 ;;
            --windows) BUILD_WIN=1 ;;
            --android) BUILD_ANDROID=1 ;;
            --switch)  BUILD_SWITCH=1 ;;
            --all)     BUILD_LINUX=1; BUILD_WIN=1; BUILD_ANDROID=1; BUILD_SWITCH=1 ;;
            *) echo "Usage: $0 [--linux] [--windows] [--android] [--switch] [--all]"; exit 1 ;;
        esac
    done
fi

mkdir -p "$BUILD_DIR" "$REL_DIR"

# ==============================================================================
# 1. Linux native x86_64 build + self-test + portable AppImage
# ==============================================================================
if [ "$BUILD_LINUX" -eq 1 ]; then
    echo "=== [Linux] Building static guandan & Guandan-v${VERSION}-x86_64.AppImage ==="
    mkdir -p "$BUILD_DIR/linux"
    SDL2_LINUX_A="$PORTLIBS_LINUX/sdl2/lib/libSDL2.a"
    APPIMAGE_RT="$PORTLIBS_LINUX/appimage/runtime-x86_64"
    if [[ ! -f "$SDL2_LINUX_A" ]]; then
        echo "ERROR: portable static SDL2 not found at $SDL2_LINUX_A" >&2
        exit 1
    fi
    if [[ ! -f "$APPIMAGE_RT" ]]; then
        echo "ERROR: AppImage runtime not found at $APPIMAGE_RT" >&2
        exit 1
    fi

    g++ -O2 -std=c++17 -Wall -Wextra -DGUANDAN_VERSION="\"${VERSION}\"" \
        -I"$PORTLIBS_LINUX/sdl2/include/SDL2" -I/usr/include/freetype2 \
        "${SRCS[@]}" \
        "$SDL2_LINUX_A" \
        /usr/lib/x86_64-linux-gnu/libfreetype.a \
        /usr/lib/x86_64-linux-gnu/libpng16.a \
        /usr/lib/x86_64-linux-gnu/libbz2.a \
        /usr/lib/x86_64-linux-gnu/libbrotlidec.a \
        /usr/lib/x86_64-linux-gnu/libbrotlicommon.a \
        /usr/lib/x86_64-linux-gnu/libz.a \
        -static-libstdc++ -static-libgcc \
        -lm -ldl -lpthread -lrt \
        -o "$BUILD_DIR/linux/guandan"
    ln -sfn "$ROOT_DIR/assets" "$BUILD_DIR/linux/assets"
    echo "Checking dynamic library dependencies (should be glibc only):"
    ldd "$BUILD_DIR/linux/guandan"
    "$BUILD_DIR/linux/guandan" --selftest

    APPDIR="$BUILD_DIR/linux_appdir"
    rm -rf "$APPDIR"
    mkdir -p "$APPDIR/usr/bin/assets/fonts" "$APPDIR/usr/bin/assets/models" "$APPDIR/usr/bin/assets/art"

    cp -f "$BUILD_DIR/linux/guandan" "$APPDIR/usr/bin/guandan"
    strip --strip-unneeded "$APPDIR/usr/bin/guandan"
    cp -f "$ROOT_DIR/assets/fonts/"*.ttf "$APPDIR/usr/bin/assets/fonts/"
    cp -f "$ROOT_DIR/assets/models/danlm_v1_q8.bin" "$APPDIR/usr/bin/assets/models/"
    cp -rf "$ROOT_DIR/assets/art/"* "$APPDIR/usr/bin/assets/art/"

    cat > "$APPDIR/AppRun" <<'EOF'
#!/usr/bin/env bash
HERE="$(dirname "$(readlink -f "$0")")"
exec "$HERE/usr/bin/guandan" "$@"
EOF
    chmod +x "$APPDIR/AppRun"

    cat > "$APPDIR/guandan.desktop" <<'EOF'
[Desktop Entry]
Type=Application
Name=Guandan (掼蛋)
Comment=Offline 2v2 Guandan Card Game with DanLM V1 RL AI
Exec=guandan
Icon=guandan
Categories=Game;CardGame;
Terminal=false
EOF

    "$PYTHON" -c "
from PIL import Image
im = Image.open('$ROOT_DIR/assets/icon.jpg').convert('RGBA')
im.save('$APPDIR/guandan.png')
"
    ln -sf guandan.png "$APPDIR/.DirIcon"

    SQUASHFS="$BUILD_DIR/guandan.squashfs"
    rm -f "$SQUASHFS"
    mksquashfs "$APPDIR" "$SQUASHFS" -root-owned -noappend -comp gzip -quiet

    OUT_APPIMAGE="$REL_DIR/Guandan-v${VERSION}-x86_64.AppImage"
    rm -f "$REL_DIR"/Guandan-v*-linux-x64.zip "$REL_DIR"/Guandan-v*-x86_64.AppImage
    cat "$APPIMAGE_RT" "$SQUASHFS" > "$OUT_APPIMAGE"
    chmod +x "$OUT_APPIMAGE"
    rm -f "$SQUASHFS"
    echo "AppImage SquashFS offset: $("$OUT_APPIMAGE" --appimage-offset)"
    ls -lh "$OUT_APPIMAGE"
fi

# ==============================================================================
# 2. Windows x64 portable ZIP
# ==============================================================================
if [ "$BUILD_WIN" -eq 1 ]; then
    echo ""
    echo "=== [Windows] Building Guandan-v${VERSION}-win64.zip ==="
    if [ -z "$MINGW_BIN" ] || [ ! -x "$MINGW_BIN/x86_64-w64-mingw32-clang++" ]; then
        echo "ERROR: llvm-mingw not found under $REPO_ROOT/dcss/tools/" >&2
        exit 1
    fi
    WIN_STAGE="$BUILD_DIR/win_pkg/Guandan"
    rm -rf "$BUILD_DIR/win_pkg"
    mkdir -p "$WIN_STAGE/assets/fonts" "$WIN_STAGE/assets/models" "$WIN_STAGE/assets/art"

    "$MINGW_BIN/x86_64-w64-mingw32-clang++" -O2 -std=c++17 -Wall -Wextra -DGUANDAN_VERSION="\"${VERSION}\"" \
        -I"$DCSS_CONTRIB/sdl2/include" \
        -I"$DCSS_CONTRIB/freetype/include" \
        -I"$DCSS_CONTRIB/zlib" \
        "${SRCS[@]}" \
        "$DCSS_WIN_CONTRIB/sdl2/libSDL2main.a" \
        "$DCSS_WIN_CONTRIB/sdl2/libSDL2.a" \
        "$DCSS_WIN_CONTRIB/freetype/libfreetype.a" \
        "$DCSS_WIN_CONTRIB/zlib/libz.a" \
        -static -lmingw32 -mwindows \
        -ldinput8 -ldxguid -luser32 -lgdi32 -lwinmm -limm32 \
        -lole32 -loleaut32 -lshell32 -lversion -luuid -lsetupapi -ladvapi32 -lm \
        -o "$WIN_STAGE/guandan.exe"

    "$MINGW_BIN/x86_64-w64-mingw32-strip" --strip-unneeded "$WIN_STAGE/guandan.exe"
    cp -f "$ROOT_DIR/assets/fonts/"*.ttf "$WIN_STAGE/assets/fonts/"
    cp -f "$ROOT_DIR/assets/models/danlm_v1_q8.bin" "$WIN_STAGE/assets/models/"
    cp -rf "$ROOT_DIR/assets/art/"* "$WIN_STAGE/assets/art/"

    OUT_WIN_ZIP="$REL_DIR/Guandan-v${VERSION}-win64.zip"
    rm -f "$REL_DIR"/Guandan-v*-win64.zip
    (cd "$BUILD_DIR/win_pkg" && zip -6qr "$OUT_WIN_ZIP" Guandan)
    unzip -tq "$OUT_WIN_ZIP"
    ls -lh "$OUT_WIN_ZIP"
fi

# ==============================================================================
# 3. Android arm64-v8a APK
# ==============================================================================
if [ "$BUILD_ANDROID" -eq 1 ]; then
    echo ""
    echo "=== [Android] Building guandan-v${VERSION}-android.apk ==="
    export PATH="$JAVA_HOME/bin:$PATH"
    TOOLCHAIN="$ANDROID_NDK/toolchains/llvm/prebuilt/linux-x86_64/bin"
    API=26
    CXX="$TOOLCHAIN/aarch64-linux-android${API}-clang++"
    STRIP="$TOOLCHAIN/llvm-strip"
    NM="$TOOLCHAIN/llvm-nm"
    READELF="$TOOLCHAIN/llvm-readelf"

    AND_BUILD="$BUILD_DIR/android"
    STAGE="$AND_BUILD/apk_stage"
    rm -rf "$AND_BUILD"
    mkdir -p "$AND_BUILD" "$STAGE/lib/arm64-v8a" "$STAGE/assets/fonts" "$STAGE/assets/models" "$STAGE/assets/art"

    "$CXX" -O2 -fPIC -shared -std=c++17 -D__ANDROID__ -DGUANDAN_VERSION="\"${VERSION}\"" \
        -I"$PORTLIBS_AND/sdl2/include/SDL2" \
        -I"$PORTLIBS_AND/sdl2/include/freetype2" \
        "${SRCS[@]}" \
        -L"$PORTLIBS_AND/sdl2/lib" \
        -L"$PORTLIBS_AND/png/lib" \
        -lfreetype -lpng -lSDL2 -lzlib \
        -landroid -llog -ldl -lm -lc++_shared \
        -o "$AND_BUILD/libmain.so"

    "$STRIP" --strip-unneeded "$AND_BUILD/libmain.so"
    "$NM" -D "$AND_BUILD/libmain.so" | grep " SDL_main$" || { echo "ERROR: SDL_main not exported!"; exit 1; }
    "$READELF" -d "$AND_BUILD/libmain.so" | grep NEEDED

    # Compile Java glue -> classes.dex
    JAVA_BUILD="$AND_BUILD/java_build"
    mkdir -p "$JAVA_BUILD/src/org/libsdl/app" "$JAVA_BUILD/src/com/games2/guandan" "$JAVA_BUILD/classes" "$JAVA_BUILD/dex"
    DCSS_SDL_JAVA="$DCSS_CONTRIB/sdl2/android-project/src/org/libsdl/app"
    cp -f "$DCSS_SDL_JAVA/SDL.java" "$DCSS_SDL_JAVA/SDLActivity.java" \
          "$DCSS_SDL_JAVA/SDLAudioManager.java" "$DCSS_SDL_JAVA/SDLControllerManager.java" \
          "$JAVA_BUILD/src/org/libsdl/app/"
    cp -f "$ROOT_DIR/android/java/com/games2/guandan/GuandanActivity.java" \
          "$JAVA_BUILD/src/com/games2/guandan/GuandanActivity.java"

    "$JAVA_HOME/bin/javac" --release 11 \
        -cp "$PLATFORM_JAR" \
        -d "$JAVA_BUILD/classes" \
        "$JAVA_BUILD/src/org/libsdl/app/"*.java \
        "$JAVA_BUILD/src/com/games2/guandan/GuandanActivity.java"

    "$BUILD_TOOLS/d8" --min-api "$API" --lib "$PLATFORM_JAR" \
        --output "$JAVA_BUILD/dex" \
        $(find "$JAVA_BUILD/classes" -name "*.class")

    cp -f "$PORTLIBS_AND/sdl2/lib/libc++_shared.so" "$STAGE/lib/arm64-v8a/"
    cp -f "$PORTLIBS_AND/sdl2/lib/libzlib.so"       "$STAGE/lib/arm64-v8a/"
    cp -f "$PORTLIBS_AND/sdl2/lib/libSDL2.so"       "$STAGE/lib/arm64-v8a/"
    cp -f "$AND_BUILD/libmain.so"                   "$STAGE/lib/arm64-v8a/"
    cp -f "$JAVA_BUILD/dex/classes.dex"             "$STAGE/classes.dex"
    cp -f "$ROOT_DIR/assets/fonts/"*.ttf            "$STAGE/assets/fonts/"
    cp -f "$ROOT_DIR/assets/models/danlm_v1_q8.bin" "$STAGE/assets/models/"
    cp -rf "$ROOT_DIR/assets/art/"*                 "$STAGE/assets/art/"

    MANIFEST="$AND_BUILD/AndroidManifest.xml"
    VCODE="$(echo "$VERSION" | awk -F. '{printf "%d", $1*100 + $2}')"
    sed -e "s/android:versionCode=\"[^\"]*\"/android:versionCode=\"$VCODE\"/" \
        -e "s/android:versionName=\"[^\"]*\"/android:versionName=\"$VERSION\"/" \
        "$ROOT_DIR/android/AndroidManifest.xml" > "$MANIFEST"

    UNALIGNED="$AND_BUILD/guandan-unaligned.apk"
    ALIGNED="$AND_BUILD/guandan-aligned.apk"
    FINAL_APK="$REL_DIR/guandan-v${VERSION}-android.apk"
    rm -f "$REL_DIR"/guandan-v*-android.apk

    # Generate multi-density square + round Android launcher icons from assets/icon.jpg
    RES_DIR="$AND_BUILD/res"
    "$PYTHON" -c "
import os
from PIL import Image, ImageDraw
src = Image.open('$ROOT_DIR/assets/icon.jpg').convert('RGBA')
densities = [('mdpi', 48), ('hdpi', 72), ('xhdpi', 96), ('xxhdpi', 144), ('xxxhdpi', 192)]
for name, sz in densities:
    d = os.path.join('$RES_DIR', f'mipmap-{name}')
    os.makedirs(d, exist_ok=True)
    sq = src.resize((sz, sz), Image.LANCZOS)
    sq.save(os.path.join(d, 'ic_launcher.png'))
    mask = Image.new('L', (sz, sz), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, sz - 1, sz - 1), fill=255)
    rd = Image.new('RGBA', (sz, sz), (0, 0, 0, 0))
    rd.paste(sq, (0, 0), mask)
    rd.save(os.path.join(d, 'ic_launcher_round.png'))
"
    "$BUILD_TOOLS/aapt2" compile --dir "$RES_DIR" -o "$AND_BUILD/res.zip"
    "$BUILD_TOOLS/aapt2" link -I "$PLATFORM_JAR" --manifest "$MANIFEST" -R "$AND_BUILD/res.zip" -o "$UNALIGNED"
    (cd "$STAGE" && zip -q -0 -r "$UNALIGNED" classes.dex lib/ assets/)
    "$BUILD_TOOLS/zipalign" -f -p 4 "$UNALIGNED" "$ALIGNED"

    KEYSTORE="$ROOT_DIR/guandan-android.keystore"
    if [ ! -f "$KEYSTORE" ]; then
        "$JAVA_HOME/bin/keytool" -genkeypair -v \
            -keystore "$KEYSTORE" \
            -alias guandan \
            -keyalg RSA -keysize 2048 -validity 10000 \
            -storepass guandan123 -keypass guandan123 \
            -dname "CN=Guandan Offline, O=Games2, C=US"
    fi

    "$BUILD_TOOLS/apksigner" sign \
        --ks "$KEYSTORE" \
        --ks-key-alias guandan \
        --ks-pass pass:guandan123 \
        --key-pass pass:guandan123 \
        --out "$FINAL_APK" \
        "$ALIGNED"
    rm -f "${FINAL_APK}.idsig"

    "$BUILD_TOOLS/zipalign" -c -p 4 "$FINAL_APK"
    "$BUILD_TOOLS/apksigner" verify --verbose "$FINAL_APK"
    ls -lh "$FINAL_APK"
fi

# ==============================================================================
# 4. Nintendo Switch (.xci -> portable Eden .zip)
# ==============================================================================
if [ "$BUILD_SWITCH" -eq 1 ]; then
    echo ""
    echo "=== [Switch] Building EdenGuandan${VERSION}.zip ==="
    export DEVKITPRO="$DKP"
    SW_BUILD="$BUILD_DIR/switch"
    ROMFS="$SW_BUILD/romfs"
    rm -rf "$SW_BUILD"
    mkdir -p "$SW_BUILD" "$ROMFS/fonts" "$ROMFS/models" "$ROMFS/art"

    ARCH_FLAGS="-march=armv8-a+crc+crypto -mtune=cortex-a57 -mtp=soft -fPIE"
    "$DKP/devkitA64/bin/aarch64-none-elf-g++" -O2 -std=c++17 $ARCH_FLAGS -D__SWITCH__ -DGUANDAN_VERSION="\"${VERSION}\"" \
        -isystem "$DKP/libnx/include" \
        -isystem "$DKP/portlibs/switch/include" \
        -isystem "$DKP/portlibs/switch/include/SDL2" \
        -isystem "$DKP/portlibs/switch/include/freetype2" \
        "${SRCS[@]}" \
        -specs="$DKP/libnx/switch.specs" \
        -L"$DKP/portlibs/switch/lib" \
        -L"$DKP/libnx/lib" \
        -lSDL2 -lfreetype -lharfbuzz -lbz2 -lpng16 \
        -lEGL -lglapi -ldrm_nouveau -lz -lnx -lm -lpthread \
        -o "$SW_BUILD/guandan.elf"

    cp -f "$ROOT_DIR/assets/fonts/"*.ttf "$ROMFS/fonts/"
    cp -f "$ROOT_DIR/assets/models/danlm_v1_q8.bin" "$ROMFS/models/"
    cp -rf "$ROOT_DIR/assets/art/"* "$ROMFS/art/"

    # Locate Eden template zip
    OUT_ZIP="$REL_DIR/EdenGuandan${VERSION}.zip"
    REF_EDEN=""
    for cand in \
        "$REPO_ROOT/game_mods/daifugou_switch/release/EdenDaifugou"*.zip \
        "$REPO_ROOT/game_mods/igs_collection/release/EdenIGS"*.zip \
        "$REPO_ROOT/game_mods/slay_the_spire/sts_switch/release/EdenStS"*.zip \
        "$REL_DIR/EdenGuandan"*.zip; do
        if [[ -f "$cand" && "$cand" != "$OUT_ZIP" ]]; then
            REF_EDEN="$cand"
            break
        fi
    done

    KEYS="${KEYS:-/home/chih/.local/share/eden/keys/prod.keys}"
    TMP_KEYS=""
    if [[ ! -f "$KEYS" && -n "$REF_EDEN" ]]; then
        TMP_KEYS="$SW_BUILD/prod.keys"
        "$PYTHON" - "$REF_EDEN" "$TMP_KEYS" <<'PY'
import sys, zipfile
ref_zip, dst = sys.argv[1:3]
with zipfile.ZipFile(ref_zip, "r") as zf:
    match = [n for n in zf.namelist() if n.endswith("/eden/user/keys/prod.keys")]
    if not match:
        raise SystemExit("prod.keys not found inside template zip")
    with open(dst, "wb") as out:
        out.write(zf.read(match[0]))
PY
        KEYS="$TMP_KEYS"
    fi

    XCI_FILE="$SW_BUILD/Guandan_Switch_v${VERSION}.xci"
    "$PYTHON" "$PORTLIBS_SW/pack-switch-xci.py" \
        --elf "$SW_BUILD/guandan.elf" \
        --romfs-dir "$ROMFS" \
        --icon "$ROOT_DIR/assets/icon.jpg" \
        --title "Guandan" \
        --title-id "0x01006DA000010000" \
        --author "Games2" \
        --version "$VERSION" \
        --dkp-bin "$DKP/tools/bin" \
        --keys "$KEYS" \
        --out "$XCI_FILE"

    if [[ -n "$TMP_KEYS" ]]; then
        rm -f "$TMP_KEYS"
    fi

    if [[ -n "$REF_EDEN" ]]; then
        echo "Packing portable Eden bundle ${OUT_ZIP} from template ${REF_EDEN}..."
        "$PYTHON" - "$REF_EDEN" "$XCI_FILE" "$OUT_ZIP" "$VERSION" <<'PY'
import os, re, sys, zipfile

ref_zip, xci_file, out_zip, ver = sys.argv[1:5]
new_root = "EdenGuandan"
new_rom_name = f"Guandan_Switch_v{ver}.xci"

SKIP_SUBSTRS = (
    "010026300ba4a000",
    "01001b300b9be000",
    "0100ec9010258000",
    "0100df200b690000",
    "/user/log/",
    "/user/cache/launched.json",
    "/eden/user/nand/system/contents/registered/",
    "/eden/eden-cli.exe",
)

def clone_info(item, name):
    zi = zipfile.ZipInfo(name, date_time=item.date_time)
    zi.compress_type = item.compress_type
    zi.create_system = item.create_system
    zi.create_version = item.create_version
    zi.extract_version = item.extract_version
    zi.external_attr = item.external_attr
    zi.internal_attr = item.internal_attr
    zi.extra = item.extra
    zi.comment = item.comment
    zi.flag_bits = item.flag_bits & ~0x08
    return zi

with zipfile.ZipFile(ref_zip, "r") as zin, zipfile.ZipFile(out_zip, "w", allowZip64=True) as zout:
    zout.comment = zin.comment
    src_root = zin.namelist()[0].split("/")[0]
    wrote_rom = False
    for item in zin.infolist():
        fn = item.filename
        if any(s in fn.lower() for s in SKIP_SUBSTRS):
            continue
        new_fn = fn.replace(f"{src_root}/", f"{new_root}/", 1) if fn.startswith(f"{src_root}/") else fn
        if fn.startswith(f"{src_root}/game/") and (fn.endswith(".xci") or fn.endswith(".nsp")):
            if not wrote_rom:
                zi = clone_info(item, f"{new_root}/game/{new_rom_name}")
                zi.compress_type = zipfile.ZIP_STORED
                zi.file_size = os.path.getsize(xci_file)
                with open(xci_file, "rb") as rf, zout.open(zi, "w", force_zip64=True) as zf:
                    while True:
                        buf = rf.read(8 * 1024 * 1024)
                        if not buf:
                            break
                        zf.write(buf)
                wrote_rom = True
            continue
        data = zin.read(fn)
        if fn == f"{src_root}/eden/user/config/qt-config.ini":
            txt = data.decode("utf-8", errors="surrogateescape")
            txt = txt.replace(src_root, new_root)
            txt = re.sub(
                r"(?:[A-Za-z0-9_]+_Switch_[A-Za-z0-9_.-]+\.xci|daifugou_switch_mod[0-9.]+\.nsp|Guandan_Switch_v[0-9.]+\.xci)",
                new_rom_name,
                txt,
            )
            txt = re.sub(
                r"(?m)^Paths\\recentFiles=.*(\r?)$",
                rf'Paths\\recentFiles="F:/EMU/{new_root}/game/{new_rom_name}"\1',
                txt,
            )
            if "Paths\\gamedirs\\4\\path=" in txt:
                txt = re.sub(r"(?m)^Paths\\gamedirs\\size=3(\r?)$", r"Paths\\gamedirs\\size=4\1", txt)
            txt = re.sub(r"(?m)^use_docked_mode\\default=true(\r?)$", r"use_docked_mode\\default=false\1", txt)
            txt = re.sub(r"(?m)^use_docked_mode=true(\r?)$", r"use_docked_mode=false\1", txt)
            txt = re.sub(r"(?m)^use_docked_mode=1(\r?)$", r"use_docked_mode=0\1", txt)
            data = txt.encode("utf-8", errors="surrogateescape")
        zi = clone_info(item, new_fn)
        zout.writestr(zi, data, compress_type=zi.compress_type)
    assert wrote_rom, "Template zip did not contain a game/ slot!"
print(f"Wrote portable Eden bundle: {out_zip} ({os.path.getsize(out_zip) / 1048576:.2f} MiB)")
PY
        unzip -tq "$OUT_ZIP"
        for old_zip in "$REL_DIR"/EdenGuandan*.zip; do
            if [[ -f "$old_zip" && "$old_zip" != "$OUT_ZIP" ]]; then
                rm -f "$old_zip"
            fi
        done
    fi
fi

echo ""
echo "=== Release artifacts ==="
ls -lh "$REL_DIR"
