#!/usr/bin/env bash
# build.sh - Build MyQ2 (Q2DOS + ACE Bot + Random DM + Slow HP/Ammo Regen) for DOSBox-Pure
#
# 1. Compiles Q2.EXE (static software renderer, SB16/GUS sound, DOS mouse) via DJGPP
# 2. Compiles classic baseq2/gamex86.dxe (Classic SP/DM + slow HP/ammo regen)
# 3. Compiles ace/gamex86.dxe (ACE Bot + Random DM + item shuffle + mutators + regen)
# 4. Packs native BOT DM Main Menu button into baseq2/pak3.pak & ACE Bot .nod pathways into ace/nav/
# 5. Packages release/quake2dospure_<VERSION>.zip with DOSBOX.BAT auto-launcher

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
VERSION="${1:-$(tr -d '[:space:]' < "${SCRIPT_DIR}/VERSION")}"
Q2SRC="${SCRIPT_DIR}/src/q2dos"
PAKS_DIR="${SCRIPT_DIR}/original_paks"
REL_DIR="${SCRIPT_DIR}/release"
BUILD_TMP="${SCRIPT_DIR}/build_tmp"
STAGE_DIR="${BUILD_TMP}/pkg"
OUT_ZIP="${REL_DIR}/quake2dospure_${VERSION}.zip"

DJGPP_DIR="/home/chih/Workspace/git/games2/old_mods/NH5/NetHack/lib/djgpp"
CWSDPMI_EXE="${DJGPP_DIR}/cwsdpmi/bin/CWSDPMI.EXE"

if [ ! -f "${PAKS_DIR}/pak0.pak" ] || [ ! -f "${PAKS_DIR}/pak1.pak" ]; then
    echo "Error: Missing pak0.pak or pak1.pak in ${PAKS_DIR}" >&2
    exit 1
fi
if [ ! -f "${PAKS_DIR}/players/male/tris.md2" ] || [ ! -f "${PAKS_DIR}/players/female/tris.md2" ]; then
    echo "Error: Missing players/ models in ${PAKS_DIR}/players/ (needed so bots & players are visible!)" >&2
    exit 1
fi
if [ ! -x "${DJGPP_DIR}/bin/i586-pc-msdosdjgpp-gcc" ]; then
    echo "Error: DJGPP cross-compiler not found at ${DJGPP_DIR}" >&2
    exit 1
fi

export PATH="${DJGPP_DIR}/bin:${DJGPP_DIR}/i586-pc-msdosdjgpp/bin:${PATH}"
export LD_LIBRARY_PATH="${DJGPP_DIR}/lib${LD_LIBRARY_PATH:+:${LD_LIBRARY_PATH}}"
export DXE_LD_LIBRARY_PATH="${DJGPP_DIR}/i586-pc-msdosdjgpp/lib"
JOBS="$(nproc 2>/dev/null || echo 4)"
COMMON_CFLAGS="-Wall -O2 -fno-strict-aliasing -fomit-frame-pointer -fcommon"

echo "=== [1/4] Building Q2.EXE (MyQ2 v${VERSION}, static ref_soft, ${JOBS} jobs) ==="
make -C "${Q2SRC}" -j"${JOBS}" -f Makefile.dj \
    CC=i586-pc-msdosdjgpp-gcc \
    CFLAGS="${COMMON_CFLAGS}" \
    REF_DXE=0 REF_STATIC_SOFT=1 \
    USE_WATT32=0 USE_GAMESPY=0 USE_CURL=0 USE_OGG=0 USE_SNDPCI=0 USE_CDAUDIO=0
i586-pc-msdosdjgpp-strip "${Q2SRC}/q2.exe"

echo "=== [2/4] Building baseq2/gamex86.dxe (Classic + Regen) ==="
make -C "${Q2SRC}/game" -j"${JOBS}" -f Makefile.dj \
    CC=i586-pc-msdosdjgpp-gcc \
    CFLAGS="${COMMON_CFLAGS}" \
    DXE3GEN=dxe3gen

echo "=== [3/4] Building ace/gamex86.dxe (ACE Bot + Random DM + Regen) ==="
make -C "${Q2SRC}/acebot" -j"${JOBS}" -f Makefile.dj \
    CC=i586-pc-msdosdjgpp-gcc \
    CFLAGS="${COMMON_CFLAGS}" \
    DXE3GEN=dxe3gen

echo "=== [4/4] Packaging DOSBox-Pure ZIP (MyQ2 v${VERSION}) ==="
rm -rf "${STAGE_DIR}"
mkdir -p "${STAGE_DIR}/baseq2" "${STAGE_DIR}/ace/nav" "${REL_DIR}"

cp -f "${Q2SRC}/q2.exe" "${STAGE_DIR}/Q2.EXE"
if [ -f "${CWSDPMI_EXE}" ]; then
    cp -f "${CWSDPMI_EXE}" "${STAGE_DIR}/CWSDPMI.EXE"
elif [ -f "${Q2SRC}/CWSDPMI.EXE" ]; then
    cp -f "${Q2SRC}/CWSDPMI.EXE" "${STAGE_DIR}/CWSDPMI.EXE"
fi

# Original retail paks (players/ is packed in pak3.pak for full 8.3 DOS long-filename support)
cp -f "${PAKS_DIR}/pak0.pak" "${STAGE_DIR}/baseq2/pak0.pak"
cp -f "${PAKS_DIR}/pak1.pak" "${STAGE_DIR}/baseq2/pak1.pak"
if [ -f "${PAKS_DIR}/pak2.pak" ]; then
    cp -f "${PAKS_DIR}/pak2.pak" "${STAGE_DIR}/baseq2/pak2.pak"
fi

# Pack native Main Menu PCX buttons + official players/ models (into pak3.pak for 100% 8.3 DOS compatibility!)
python3 - "${PAKS_DIR}/pak0.pak" "${PAKS_DIR}/players" "${STAGE_DIR}/baseq2/pak3.pak" <<'PYEOF'
import io, os, struct, sys
from PIL import Image, ImageDraw, ImageFont

pak0_path, players_dir, out_pak = sys.argv[1], sys.argv[2], sys.argv[3]

# Extract exact Quake II 256-color palette and m_main_options pill plaque template from pak0.pak
with open(pak0_path, "rb") as f:
    ident, dirofs, dirlen = struct.unpack("<4sII", f.read(12))
    f.seek(dirofs)
    entries_pak0 = {
        name.split(b"\0", 1)[0]: (ofs, length)
        for name, ofs, length in (struct.unpack("<56sII", f.read(64)) for _ in range(dirlen // 64))
    }
    ofs, length = entries_pak0[b"pics/m_main_options.pcx"]
    f.seek(ofs)
    tpl_unlit = Image.open(io.BytesIO(f.read(length)))
    tpl_unlit.load()
    pal = tpl_unlit.getpalette()

    ofs, length = entries_pak0[b"pics/m_main_options_sel.pcx"]
    f.seek(ofs)
    tpl_sel = Image.open(io.BytesIO(f.read(length)))
    tpl_sel.load()

assert pal is not None, "Could not read Quake II palette from pak0.pak"

def nearest_idx(r, g, b):
    best_i, best_d = 0, 10**9
    for i in range(255):  # reserve 255 for transparency!
        dr = r - pal[i*3]
        dg = g - pal[i*3+1]
        db = b - pal[i*3+2]
        d = dr*dr + dg*dg + db*db
        if d < best_d:
            best_d, best_i = d, i
    return best_i

def make_q2_button_pcx(label, selected):
    # Clone the authentic 150x32 rounded pill plaque (with bolt hole & rim bevel) from m_main_options
    img = (tpl_sel if selected else tpl_unlit).copy()
    w, h = img.size
    px = img.load()

    # Sample the exact vertical brushed-steel texture from the clean column x=17 (between bolt & text)
    # so erasing the old text leaves ZERO seam!
    col_sample = [px[17, y] for y in range(h)]
    for y in range(4, h - 4):
        fill_c = col_sample[y] if col_sample[y] != 255 else nearest_idx(47, 43, 43)
        for x in range(18, w - 9):
            if px[x, y] != 255:
                px[x, y] = fill_c

    # Load bold serif font matching Quake II's engraved serif Main Menu typography
    font = None
    for fp in (
        "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf",
        "/usr/share/fonts/truetype/freefont/FreeSerifBold.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    ):
        if os.path.exists(fp):
            font = ImageFont.truetype(fp, 21)
            break
    if font is None:
        font = ImageFont.load_default()

    mask = Image.new("L", (w, h), 0)
    mdraw = ImageDraw.Draw(mask)
    bbox = mdraw.textbbox((0, 0), label, font=font)
    th = bbox[3] - bbox[1]
    # Left-align at x=20 to match GAME / MULTIPLAYER / OPTIONS / VIDEO / QUIT exactly!
    tx = 20 - bbox[0]
    ty = (h - th) // 2 - bbox[1] - 1
    mdraw.text((tx, ty), label, fill=255, font=font)
    mpx = mask.load()

    # Match Quake II's exact engraved charcoal-steel palette (subtle silver catchlight, dark recess)
    c_dark = nearest_idx(15, 13, 13)
    c_mid  = nearest_idx(45, 42, 42)
    c_hi   = nearest_idx(145, 145, 140) if selected else nearest_idx(102, 98, 96)
    c_hi2  = nearest_idx(195, 195, 190) if selected else nearest_idx(118, 114, 112)

    # Subtle bottom-right drop shadow + top-left catchlight bevel
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            if mpx[x, y] > 120:
                if mpx[x + 1, y + 1] <= 120 and px[x + 1, y + 1] != 255:
                    px[x + 1, y + 1] = c_dark
                if mpx[x - 1, y - 1] <= 120 and px[x - 1, y - 1] != 255:
                    px[x - 1, y - 1] = c_hi

    # Engraved metallic interior fill
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            if mpx[x, y] > 120:
                if mpx[x, y - 1] <= 120:
                    px[x, y] = c_hi2
                elif mpx[x, y + 1] <= 120:
                    px[x, y] = c_dark
                else:
                    px[x, y] = c_mid

    buf = io.BytesIO()
    img.save(buf, format="PCX")
    return buf.getvalue()

items = []
# Add native Main Menu button PCX for BOT DM
items.append((b"pics/m_main_botdm.pcx",      make_q2_button_pcx("BOT DM", False)))
items.append((b"pics/m_main_botdm_sel.pcx",  make_q2_button_pcx("BOT DM", True)))

# Add official Quake II player models, VWep weapon models, skins, and voices (supports long names in pure 8.3 DOS!)
for root, dirs, files in os.walk(players_dir):
    dirs.sort()
    for fn in sorted(files):
        full = os.path.join(root, fn)
        rel = os.path.relpath(full, players_dir).replace(os.sep, "/")
        pak_entry = f"players/{rel}".encode("ascii")
        with open(full, "rb") as pf:
            items.append((pak_entry, pf.read()))

entries = []
offset = 12
with open(out_pak, "wb") as out:
    out.write(b"PACK\x00\x00\x00\x00\x00\x00\x00\x00")
    for name, data in items:
        assert len(name) < 56, f"Entry name too long: {name}"
        out.write(data)
        entries.append((name, offset, len(data)))
        offset += len(data)
    dirofs = offset
    for name, ofs, length in entries:
        out.write(struct.pack("<56sII", name.ljust(56, b"\x00"), ofs, length))
    dirlen = len(entries) * 64
    out.seek(0)
    out.write(struct.pack("<4sII", b"PACK", dirofs, dirlen))

print(f"Packed {len(entries)} entries (maps + menu PCXs) into {out_pak}")
PYEOF

# Game DXE modules
cp -f "${Q2SRC}/game/gamex86.dxe" "${STAGE_DIR}/baseq2/gamex86.dxe"
cp -f "${Q2SRC}/acebot/gamex86.dxe" "${STAGE_DIR}/ace/gamex86.dxe"

# ACE Bot prebuilt pathway node tables (.nod) for official DM maps q2dm1-q2dm8
for m in q2dm1 q2dm2 q2dm3 q2dm4 q2dm5 q2dm6 q2dm7 q2dm8; do
    if [ ! -f "${SCRIPT_DIR}/nav/${m}.nod" ]; then
        echo "Error: Missing ACE Bot nav file ${SCRIPT_DIR}/nav/${m}.nod" >&2
        exit 1
    fi
    cp -f "${SCRIPT_DIR}/nav/${m}.nod" "${STAGE_DIR}/ace/nav/${m}.nod"
done

# Modern WASD + freelook + MyQ2 defaults in baseq2/autoexec.cfg
cat > "${STAGE_DIR}/baseq2/autoexec.cfg" <<'CFGEOF'
// MyQ2 DOSBox-Pure Defaults
set freelook "1"
set lookspring "0"
set lookstrafe "0"
set m_pitch "0.022"
set sensitivity "5"
set crosshair "1"
set cl_run "1"
set vid_ref "soft"
set sw_mode "1"
set viewsize "100"
set fov "90"

// Modern WASD + Mouse controls
bind w "+forward"
bind s "+back"
bind a "+moveleft"
bind d "+moveright"
bind SPACE "+moveup"
bind CTRL "+movedown"
bind MOUSE1 "+attack"
bind MOUSE2 "+moveup"
bind MWHEELUP "weapnext"
bind MWHEELDOWN "weapprev"
bind q "weapprev"
bind e "weapnext"
bind r "menu_randomdm"

// MyQ2 defaults (Slow HP & Ammo regen ON, Random Bot DM & SP Randomizer ready)
set ctf "0"
set myq2_hpregen "1"
set myq2_ammoregen "1"
set myq2_shuffle "1"
set myq2_mutator "1"
set myq2_bots "-1"
set myq2_botskill "1"
set myq2_sp_random "1"
set fraglimit "20"

echo "MyQ2 loaded! Press [R] on Main Menu (or Multiplayer -> Random Bot DM) to play!"
CFGEOF

# DOSBOX.BAT auto-launcher for DOSBox-Pure (no +args so d1 demo + Main Menu boot cleanly!)
printf '@ECHO OFF\r\nQ2.EXE\r\nEXIT\r\n' > "${STAGE_DIR}/DOSBOX.BAT"
printf '@ECHO OFF\r\nQ2.EXE\r\nEXIT\r\n' > "${STAGE_DIR}/MYQ2.BAT"

rm -f "${OUT_ZIP}"
(cd "${STAGE_DIR}" && zip -1 -r -q "${OUT_ZIP}" .)

rm -rf "${BUILD_TMP}"

echo "==> Build complete!"
echo "    DOSBox-Pure ZIP: ${OUT_ZIP} ($(du -h "${OUT_ZIP}" | cut -f1))"
echo "    Q2.EXE:          $(ls -lh "${Q2SRC}/q2.exe" | awk '{print $5}')"
echo "    baseq2 DXE:      $(ls -lh "${Q2SRC}/game/gamex86.dxe" | awk '{print $5}')"
echo "    acebot DXE:      $(ls -lh "${Q2SRC}/acebot/gamex86.dxe" | awk '{print $5}')"
