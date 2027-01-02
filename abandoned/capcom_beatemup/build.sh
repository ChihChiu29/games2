#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

VERSION="$(tr -d '[:space:]' < VERSION)"
PYTHON="/home/chih/Workspace/venv/bin/python3"
[[ -x "$PYTHON" ]] || PYTHON="python3"

"$PYTHON" patch_capcom_switch.py "$@"

XCI_FILE="work/CapcomBeatEmUp_Switch_v1.0.1_mod${VERSION}.xci"
REF_ZIP="original/YuzuCapcom.zip"
OUT_ZIP="release/YuzuCapcom_mod${VERSION}.zip"

if [[ -f "$REF_ZIP" && -f "$XCI_FILE" ]]; then
  echo "Packing portable Yuzu bundle ${OUT_ZIP} from ${REF_ZIP}..."
  "$PYTHON" - "$REF_ZIP" "$XCI_FILE" "$OUT_ZIP" "$VERSION" <<'PY'
import os, sys, zipfile

ref_zip, xci_file, out_zip, ver = sys.argv[1:5]
new_xci_name = f"CapcomBeatEmUp_Switch_v1.0.1_mod{ver}.xci"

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
    wrote_xci = False
    for item in zin.infolist():
        fn = item.filename
        if fn.startswith("YuzuCapcom/ROM/") and fn.endswith(".xci"):
            if not wrote_xci:
                zi = clone_info(item, f"YuzuCapcom/ROM/{new_xci_name}")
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
        zi = clone_info(item, fn)
        zout.writestr(zi, data, compress_type=zi.compress_type)
    assert wrote_xci, "Template zip did not contain a YuzuCapcom/ROM/*.xci slot!"
print(f"Wrote portable Yuzu bundle: {out_zip} ({os.path.getsize(out_zip) / 1048576:.2f} MiB)")
PY
  unzip -tq "${OUT_ZIP}"
  echo "Verified ZIP integrity: ${OUT_ZIP}"
fi
