#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

VERSION="$(tr -d '[:space:]' < VERSION)"
PYTHON="/home/chih/Workspace/venv/bin/python3"
[[ -x "$PYTHON" ]] || PYTHON="python3"

"$PYTHON" patch_igs_switch.py "$@"

XCI_FILE="work/IGSClassicArcade_Switch_v131072_mod${VERSION}.xci"

# Pack portable Eden bundle into release/ (preferred emulator zip output per AGENTS.md)
REF_EDEN=""
for cand in \
  ../slay_the_spire/sts_switch/release/EdenStS*.zip \
  ../streets_of_rage_4/sor4_switch/release/EdenSoR4*.zip \
  release/EdenIGS*.zip; do
  if [[ -f "$cand" && "$cand" != "release/EdenIGS${VERSION}.zip" ]]; then
    REF_EDEN="$cand"
    break
  fi
done

if [[ -n "$REF_EDEN" && -f "$XCI_FILE" ]]; then
  OUT_ZIP="release/EdenIGS${VERSION}.zip"
  echo "Packing portable Eden bundle ${OUT_ZIP} from template ${REF_EDEN}..."
  "$PYTHON" - "$REF_EDEN" "$XCI_FILE" "$OUT_ZIP" "$VERSION" <<'PY'
import os, re, sys, zipfile

ref_zip, xci_file, out_zip, ver = sys.argv[1:5]
new_xci_name = f"IGSClassicArcade_Switch_v131072_mod{ver}.xci"

SKIP_SUBSTRS = (
    "010026300ba4a000",
    "01001b300b9be000",
    "0100ec9010258000",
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
    # Detect template root folder (e.g. EdenStS/ or EdenSoR4/)
    src_root = zin.namelist()[0].split("/")[0]
    wrote_xci = False
    for item in zin.infolist():
        fn = item.filename
        if any(s in fn.lower() for s in SKIP_SUBSTRS):
            continue
        new_fn = fn.replace(f"{src_root}/", "EdenIGS/", 1) if fn.startswith(f"{src_root}/") else fn
        if fn.startswith(f"{src_root}/game/") and fn.endswith(".xci"):
            if not wrote_xci:
                zi = clone_info(item, f"EdenIGS/game/{new_xci_name}")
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
            txt = txt.replace(src_root, "EdenIGS")
            txt = re.sub(r"[A-Za-z0-9_]+_Switch_[A-Za-z0-9_.-]+\.xci", new_xci_name, txt)
            data = txt.encode("utf-8", errors="surrogateescape")
        zi = clone_info(item, new_fn)
        zout.writestr(zi, data, compress_type=zi.compress_type)
    assert wrote_xci, "Template zip did not contain a game/*.xci slot!"
print(f"Wrote portable Eden bundle: {out_zip} ({os.path.getsize(out_zip) / 1048576:.2f} MiB)")
PY
  unzip -tq "${OUT_ZIP}"
  echo "Verified ZIP integrity: ${OUT_ZIP}"
fi
