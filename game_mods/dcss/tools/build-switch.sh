#!/usr/bin/env bash
set -euo pipefail

# Build DCSS Chaos Edition Nintendo Switch Gamecard (.xci) using devkitA64 + libnx
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TOOLS_DIR="$ROOT_DIR/tools"
REL_DIR="$ROOT_DIR/release"
DKP="$TOOLS_DIR/devkitpro"
export DEVKITPRO="$DKP"
SW_DIR="$TOOLS_DIR/build-switch"
SW_SRC="$SW_DIR/crawl-ref/source"
LINUX_SRC="$TOOLS_DIR/build-linux/crawl-ref/source"
VERSION="$(tr -d '[:space:]' < "$ROOT_DIR/VERSION")"
BASE_VER="0.34.1"
JOBS="${JOBS:-3}"

CC="$DKP/devkitA64/bin/aarch64-none-elf-gcc"
CXX="$DKP/devkitA64/bin/aarch64-none-elf-g++"
AR="$DKP/devkitA64/bin/aarch64-none-elf-ar"

mkdir -p "$SW_DIR" "$REL_DIR"

echo "=== Syncing source tree to $SW_DIR ==="
rsync -a --checksum \
    --exclude='.git/' \
    --exclude='crawl-ref/source/*.o' \
    --exclude='crawl-ref/source/*.d' \
    --exclude='crawl-ref/source/*.a' \
    --exclude='crawl-ref/source/*.exe' \
    --exclude='crawl-ref/source/crawl*' \
    --exclude='crawl-ref/source/.cflags' \
    --exclude='crawl-ref/source/build.h' \
    --exclude='crawl-ref/source/compflag.h' \
    --exclude='crawl-ref/source/config.h' \
    --exclude='crawl-ref/source/rltiles/*.o' \
    --exclude='crawl-ref/source/rltiles/tilegen' \
    --exclude='crawl-ref/source/contrib/build/' \
    --exclude='crawl-ref/source/contrib/install/' \
    --exclude='crawl-ref/source/android-project/' \
    "$ROOT_DIR/src/" "$SW_DIR/"

# Copy generated host headers/sources from build-linux if present (rltiles, levcomp, etc.)
if [ -d "$LINUX_SRC" ]; then
    for f in species-data.h species-groups.h species-type.h aptitudes.h \
             job-data.h job-groups.h job-type.h mon-data.h form-data.h \
             transformation.h art-data.h art-enum.h art-func.h \
             cmd-name.h compflag.h build.h config.h \
             util/levcomp.tab.cc util/levcomp.tab.h util/levcomp.lex.cc; do
        if [ -f "$LINUX_SRC/$f" ] && [ ! -f "$SW_SRC/$f" ]; then
            mkdir -p "$(dirname "$SW_SRC/$f")"
            cp -p "$LINUX_SRC/$f" "$SW_SRC/$f"
        fi
    done
    mkdir -p "$SW_SRC/rltiles"
    for f in "$LINUX_SRC"/rltiles/tiledef-*.cc "$LINUX_SRC"/rltiles/tiledef-*.h "$LINUX_SRC"/rltiles/status-icon-sizes.h; do
        [ -f "$f" ] && [ ! -f "$SW_SRC/rltiles/$(basename "$f")" ] && cp -p "$f" "$SW_SRC/rltiles/"
    done
fi

# Switch-specific config.h tweaks (no backtrace/execinfo/fdatasync on libnx)
python3 - "$SW_SRC/config.h" <<'PYEOF'
import sys, re
p = sys.argv[1]
orig = open(p).read()
txt = orig
for sym in ["HAVE_BACKTRACE_SYMBOLS", "HAVE_FDATASYNC", "HAVE_UTIMES", "HAVE_MKSTEMP"]:
    txt = re.sub(rf'^#define {sym}\b.*$', f'/* #undef {sym} */', txt, flags=re.M)
if txt != orig:
    open(p, "w").write(txt)
PYEOF

ARCH_FLAGS="-march=armv8-a+crc+crypto -mtune=cortex-a57 -mtp=soft -fPIE"
COMMON_INC="-I$SW_SRC -I$SW_SRC/util -I$SW_SRC/contrib/lua/src -I$SW_SRC/contrib/sqlite -I$SW_SRC/contrib/pcre -isystem $DKP/libnx/include -isystem $DKP/portlibs/switch/include -isystem $DKP/portlibs/switch/include/SDL2 -isystem $DKP/portlibs/switch/include/freetype2"
COMMON_DEFS="-D__SWITCH__ -DUSE_TILE -DUSE_TILE_LOCAL -DUSE_SDL -DUSE_GL -DUSE_GLES -DUSE_FT -DREGEX_PCRE -DCLUA_BINDINGS -DWIZARD -DPROPORTIONAL_FONT=\"dat/tiles/DejaVuSans.ttf\" -DMONOSPACED_FONT=\"dat/tiles/DejaVuSansMono.ttf\""

OBJ_DIR="$SW_DIR/obj-switch"
mkdir -p "$OBJ_DIR/lua" "$OBJ_DIR/sqlite" "$OBJ_DIR/pcre" "$OBJ_DIR/rltiles" "$OBJ_DIR/util"

echo "=== Building Switch contribs (lua, sqlite, pcre) ==="
# 1. Lua 5.1
LUA_LIB="$OBJ_DIR/liblua.a"
if [ ! -f "$LUA_LIB" ]; then
    LUA_SRCS=(lapi lcode lctype ldebug ldo ldump lfunc lgc llex lmem lobject lopcodes lparser lstate lstring ltable ltm lundump lvm lzio lauxlib lbaselib lcorolib ldblib liolib lmathlib loslib ltablib lstrlib lutf8lib loadlib linit)
    for s in "${LUA_SRCS[@]}"; do
        [ -f "$SW_SRC/contrib/lua/src/${s}.c" ] || continue
        "$CC" -O2 $ARCH_FLAGS -D__SWITCH__ -isystem "$DKP/libnx/include" \
            -c "$SW_SRC/contrib/lua/src/${s}.c" -o "$OBJ_DIR/lua/${s}.o"
    done
    "$AR" rcs "$LUA_LIB" "$OBJ_DIR"/lua/*.o
fi

# 2. SQLite3 (unix-none / no WAL / single-threaded for Switch SD card)
SQLITE_LIB="$OBJ_DIR/libsqlite3.a"
if [ ! -f "$SQLITE_LIB" ]; then
    "$CC" -O2 $ARCH_FLAGS -D__SWITCH__ -isystem "$DKP/libnx/include" \
        -DSQLITE_OS_UNIX=1 -DSQLITE_OMIT_WAL=1 -DSQLITE_TEMP_STORE=3 \
        -DSQLITE_THREADSAFE=0 -DSQLITE_OMIT_LOAD_EXTENSION=1 \
        -DSQLITE_DEFAULT_LOCKING_MODE=1 -DSQLITE_WITHOUT_ZONEMALLOC=1 \
        -c "$SW_SRC/contrib/sqlite/sqlite3.c" -o "$OBJ_DIR/sqlite/sqlite3.o"
    "$AR" rcs "$SQLITE_LIB" "$OBJ_DIR/sqlite/sqlite3.o"
fi

# 3. PCRE (from contrib/pcre)
PCRE_LIB="$OBJ_DIR/libpcre.a"
if [ ! -f "$PCRE_LIB" ]; then
    PCRE_SRCS=(pcre_byte_order pcre_chartables pcre_compile pcre_config pcre_dfa_exec pcre_exec pcre_fullinfo pcre_get pcre_globals pcre_jit_compile pcre_maketables pcre_newline pcre_ord2utf8 pcre_refcount pcre_string_utils pcre_study pcre_tables pcre_ucd pcre_valid_utf8 pcre_version pcre_xclass)
    for bn in "${PCRE_SRCS[@]}"; do
        "$CC" -O2 $ARCH_FLAGS -D__SWITCH__ -DHAVE_CONFIG_H -DPCRE_STATIC -DSUPPORT_PCRE8 -DSUPPORT_UTF -DSUPPORT_UCP \
            -I"$SW_SRC/contrib/pcre" -isystem "$DKP/libnx/include" \
            -c "$SW_SRC/contrib/pcre/${bn}.c" -o "$OBJ_DIR/pcre/${bn}.o"
    done
    "$AR" rcs "$PCRE_LIB" "$OBJ_DIR"/pcre/*.o
fi

echo "=== Generating Switch Makefile.switch and compiling DCSS (JOBS=$JOBS) ==="
python3 - "$SW_SRC" "$OBJ_DIR" "$DKP" "$LUA_LIB" "$SQLITE_LIB" "$PCRE_LIB" <<'PYEOF'
import os, re, sys

sw_src, obj_dir, dkp, lua_lib, sqlite_lib, pcre_lib = sys.argv[1:]

# Parse OBJECTS from Makefile.obj
txt = open(os.path.join(sw_src, "Makefile.obj")).read()
# Join continuation lines
txt = txt.replace("\\\n", " ")

def extract_objs(var_name):
    m = re.search(rf'^{var_name}\s*[:+?]?=\s*(.*)$', txt, re.M)
    if not m:
        return []
    return [tok for tok in m.group(1).split() if tok.endswith(".o")]

objs = []
# Grab all *.o from OBJECTS and TILE_LOCAL_OBJECTS (excluding win32/osx/web/console)
for line in txt.splitlines():
    if re.match(r'^(OBJECTS|TILE_OBJECTS|TILE_LOCAL_OBJECTS|TILES_OBJECTS)\s*[:+?]?=', line):
        pass

# Parse conditional blocks simply: read Makefile.obj + Makefile for tile local objects
all_o = []
for m in re.finditer(r'\b([a-zA-Z0-9_./-]+\.o)\b', txt):
    o = m.group(1)
    if any(bad in o for bad in ["libw32", "libosx", "libunix", "webserver", "webtiles", "winmain", "android", "curses", "libconsole", "tileweb", "windowmanager-osx", "crash-win", "tilesdl-web", "catch2-tests", "util/monster"]):
        continue
    if o not in all_o:
        all_o.append(o)

# Ensure essential SDL/GL/FT/rltiles/main/levcomp objects are present
extra_cc = [
    "main.cc", "tilesdl.cc", "windowmanager-sdl.cc",
    "glwrapper-ogl.cc", "fontwrapper-ft.cc", "libgui.cc", "tilebuf.cc",
    "tiledgnbuf.cc", "tilefont.cc", "tilereg.cc", "tilereg-abl.cc",
    "tilereg-cmd.cc", "tilereg-crt.cc", "tilereg-dgn.cc", "tilereg-doll.cc",
    "tilereg-grid.cc", "tilereg-inv.cc", "tilereg-map.cc", "tilereg-mem.cc",
    "tilereg-mon.cc", "tilereg-msg.cc", "tilereg-skl.cc", "tilereg-spl.cc",
    "tilereg-stat.cc", "tilereg-tab.cc", "tilereg-text.cc", "tiletex.cc",
    "tilepick.cc", "tilepick-p.cc", "tileview.cc", "tiledoll.cc",
    "tilemcache.cc", "tilecell.cc", "switch-ui.cc", "chaos-mod.cc",
    "util/levcomp.tab.cc", "util/levcomp.lex.cc",
    "rltiles/tiledef-floor.cc", "rltiles/tiledef-wall.cc",
    "rltiles/tiledef-feat.cc", "rltiles/tiledef-main.cc",
    "rltiles/tiledef-player.cc", "rltiles/tiledef-gui.cc",
    "rltiles/tiledef-icons.cc", "rltiles/tiledef-dngn.cc",
    "rltiles/tiledef-unrand.cc",
]
for cc in extra_cc:
    o = cc[:-3] + ".o"
    if o not in all_o:
        all_o.append(o)

# Filter only objects whose .cc actually exists
valid_o = []
for o in all_o:
    cc = os.path.join(sw_src, o[:-2] + ".cc")
    if os.path.exists(cc):
        valid_o.append(o)

mk_path = os.path.join(obj_dir, "Makefile.switch")
with open(mk_path, "w") as f:
    f.write(f"CXX := {dkp}/devkitA64/bin/aarch64-none-elf-g++\n")
    f.write(f"SW_SRC := {sw_src}\n")
    f.write(f"OBJ_DIR := {obj_dir}\n")
    f.write(
        "CXXFLAGS := -std=gnu++11 -O2 -pipe -march=armv8-a+crc+crypto -mtune=cortex-a57 -mtp=soft -fPIE "
        "-D__SWITCH__ -DUSE_TILE -DUSE_TILE_LOCAL -DUSE_SDL -DUSE_GL -DUSE_GLES -DUSE_FT "
        "-DREGEX_PCRE -DCLUA_BINDINGS -DWIZARD "
        "-DPROPORTIONAL_FONT='\"dat/tiles/DejaVuSans.ttf\"' "
        "-DMONOSPACED_FONT='\"dat/tiles/DejaVuSansMono.ttf\"' "
        "-Wno-deprecated-declarations -Wno-unused-parameter -Wno-sign-compare "
        f"-I$(SW_SRC) -I$(SW_SRC)/util -I$(SW_SRC)/contrib/lua/src -I$(SW_SRC)/contrib/sqlite -I$(SW_SRC)/contrib/pcre "
        f"-isystem {dkp}/libnx/include -isystem {dkp}/portlibs/switch/include "
        f"-isystem {dkp}/portlibs/switch/include/SDL2 -isystem {dkp}/portlibs/switch/include/freetype2\n"
    )
    f.write(
        f"LDFLAGS := -specs={dkp}/libnx/switch.specs -march=armv8-a+crc+crypto -mtune=cortex-a57 -mtp=soft -fPIE "
        f"-L{dkp}/portlibs/switch/lib -L{dkp}/libnx/lib\n"
    )
    f.write(
        f"LIBS := {lua_lib} {sqlite_lib} {pcre_lib} "
        "-lSDL2_image -lSDL2 -lfreetype -lharfbuzz -lbz2 -lpng16 -ljpeg -lwebp -lz "
        "-lGLESv1_CM -lEGL -lglapi -ldrm_nouveau -lnx -lm -lpthread\n"
    )
    obj_list = " ".join(f"$(OBJ_DIR)/{o}" for o in valid_o)
    f.write(f"OBJS := {obj_list}\n\n")
    f.write("all: $(OBJ_DIR)/crawl-switch.elf\n\n")
    f.write(f"$(OBJ_DIR)/crawl-switch.elf: $(OBJS) {lua_lib} {sqlite_lib} {pcre_lib}\n")
    f.write("\t@echo '    LINK crawl-switch.elf'\n")
    f.write("\t@$(CXX) $(LDFLAGS) -o $@ $(OBJS) $(LIBS)\n\n")
    for o in valid_o:
        cc = o[:-2] + ".cc"
        f.write(f"$(OBJ_DIR)/{o}: $(SW_SRC)/{cc}\n")
        f.write(f"\t@mkdir -p $(dir $@)\n")
        f.write(f"\t@echo '    CXX {o}'\n")
        f.write(f"\t@$(CXX) $(CXXFLAGS) -MMD -c $< -o $@\n")
        f.write(f"-include $(OBJ_DIR)/{o[:-2]}.d\n")

print(f"Generated {mk_path} with {len(valid_o)} translation units")
PYEOF

make -f "$OBJ_DIR/Makefile.switch" -j"$JOBS"

echo "=== Packing RomFS & building Nintendo Switch .xci (v$VERSION) ==="
ROMFS="$OBJ_DIR/romfs"
rm -rf "$ROMFS"
mkdir -p "$ROMFS/dat/des" "$ROMFS/dat/dlua" "$ROMFS/dat/clua" \
         "$ROMFS/dat/database" "$ROMFS/dat/defaults" "$ROMFS/dat/descript" \
         "$ROMFS/dat/dist_bones" "$ROMFS/dat/tiles" "$ROMFS/settings"

cp -r "$SW_SRC/dat/des/"* "$ROMFS/dat/des/"
cp -r "$SW_SRC/dat/dlua/"* "$ROMFS/dat/dlua/"
echo "-- Autogenerated list of maps to load and compile:" > "$ROMFS/dat/dlua/loadmaps.lua"
(cd "$SW_SRC/dat" && find . -name '*.des' | sed 's|^\./||' | LC_ALL=C sort) | \
    while read -r x; do echo "dgn.load_des_file('$x')"; done >> "$ROMFS/dat/dlua/loadmaps.lua"
cp "$SW_SRC/dat/clua/"*.lua "$ROMFS/dat/clua/"
cp -r "$SW_SRC/dat/database/"* "$ROMFS/dat/database/"
cp -r "$SW_SRC/dat/defaults/"* "$ROMFS/dat/defaults/"
cp "$SW_SRC/dat/descript/"*.txt "$ROMFS/dat/descript/"
cp "$SW_SRC/dat/dist_bones/"* "$ROMFS/dat/dist_bones/"
cp "$SW_SRC/dat/tiles/"*.png "$ROMFS/dat/tiles/"
cp "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf" \
   "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf" "$ROMFS/dat/tiles/"
cp -r "$SW_DIR/crawl-ref/settings/"* "$ROMFS/settings/"

ICON="$OBJ_DIR/icon.jpg"
python3 - "$SW_SRC/dat/tiles/stone_soup_icon-512x512.png" "$ICON" <<'PYEOF'
import sys
try:
    from PIL import Image
    im = Image.open(sys.argv[1]).convert("RGB").resize((256, 256), Image.LANCZOS)
    im.save(sys.argv[2], "JPEG", quality=90)
except Exception as e:
    print("PIL resize fallback:", e)
PYEOF

OUT_XCI="$OBJ_DIR/dcss-chaos-${BASE_VER}-mod${VERSION}-switch.xci"
rm -f "$REL_DIR"/*.nro "$REL_DIR"/*.xci "$OUT_XCI"
python3 "$TOOLS_DIR/pack-switch-xci.py" \
    --elf "$OBJ_DIR/crawl-switch.elf" \
    --romfs-dir "$ROMFS" \
    --icon "$ICON" \
    --title "DCSS Chaos Edition" \
    --author "Chaos Mod" \
    --version "${BASE_VER}-mod${VERSION}" \
    --dkp-bin "$DKP/tools/bin" \
    --out "$OUT_XCI"
ls -lh "$OUT_XCI"

# Pack portable Eden bundle into release/EdenDCSS<VERSION>.zip (preferred emulator zip per AGENTS.md)
REF_EDEN=""
for cand in \
  "$ROOT_DIR/../igs_collection/release"/EdenIGS*.zip \
  "$ROOT_DIR/../slay_the_spire/sts_switch/release"/EdenStS*.zip \
  "$ROOT_DIR/../streets_of_rage_4/sor4_switch/release"/EdenSoR4*.zip \
  "$REL_DIR"/EdenDCSS*.zip; do
    if [[ -f "$cand" && "$cand" != "$REL_DIR/EdenDCSS${VERSION}.zip" ]]; then
        REF_EDEN="$cand"
        break
    fi
done

if [[ -n "$REF_EDEN" && -f "$OUT_XCI" ]]; then
    OUT_ZIP="$REL_DIR/EdenDCSS${VERSION}.zip"
    rm -f "$REL_DIR"/EdenDCSS*.zip
    echo "=== Packing portable Eden bundle $OUT_ZIP from $REF_EDEN ==="
    python3 - "$REF_EDEN" "$OUT_XCI" "$OUT_ZIP" "$BASE_VER" "$VERSION" <<'PYEOF'
import os, re, sys, zipfile

ref_zip, xci_file, out_zip, base_ver, ver = sys.argv[1:6]
new_xci_name = f"dcss-chaos-{base_ver}-mod{ver}-switch.xci"

SKIP_SUBSTRS = (
    "010026300ba4a000",
    "01001b300b9be000",
    "0100ec9010258000",
    "010090801972e000",
    "/user/log/",
    "/user/cache/launched.json",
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
    wrote_xci = False
    for item in zin.infolist():
        fn = item.filename
        if any(s in fn.lower() for s in SKIP_SUBSTRS):
            continue
        new_fn = fn.replace(f"{src_root}/", "EdenDCSS/", 1) if fn.startswith(f"{src_root}/") else fn
        if fn.startswith(f"{src_root}/game/") and fn.endswith(".xci"):
            if not wrote_xci:
                zi = clone_info(item, f"EdenDCSS/game/{new_xci_name}")
                zi.compress_type = zipfile.ZIP_STORED
                zi.file_size = os.path.getsize(xci_file)
                with open(xci_file, "rb") as xf, zout.open(zi, "w", force_zip64=True) as zf:
                    while True:
                        buf = xf.read(8 * 1024 * 1024)
                        if not buf:
                            break
                        zf.write(buf)
                wrote_xci = True
            continue
        data = zin.read(fn)
        if fn == f"{src_root}/eden/user/config/qt-config.ini":
            txt = data.decode("utf-8", errors="surrogateescape")
            txt = txt.replace(src_root, "EdenDCSS")
            txt = re.sub(r"[A-Za-z0-9_.-]+\.xci", new_xci_name, txt)
            data = txt.encode("utf-8", errors="surrogateescape")
        zi = clone_info(item, new_fn)
        zout.writestr(zi, data, compress_type=zi.compress_type)
    assert wrote_xci, "Template zip did not contain a game/*.xci slot!"
print(f"Wrote portable Eden bundle: {out_zip} ({os.path.getsize(out_zip) / 1048576:.2f} MiB)")
PYEOF
    unzip -tq "$OUT_ZIP"
    ls -lh "$OUT_ZIP"
else
    echo "WARNING: No Eden template zip found; copying standalone .xci to release/"
    cp -p "$OUT_XCI" "$REL_DIR/"
fi
