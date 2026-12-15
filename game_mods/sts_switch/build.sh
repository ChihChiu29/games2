#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

VERSION="$(tr -d '[:space:]' < VERSION)"
python3 patch_sts_switch.py "$@"

XCI_FILE="release/SlayTheSpire_Switch_v524288_mod${VERSION}.xci"

# Pack portable Eden bundle into release/ (preferred emulator zip output per AGENTS.md)
REF_EDEN=""
for cand in \
  "/home/chih/.gemini/antigravity-cli/brain/74dbc784-c681-4742-9a59-9fe4ede221d5/scratch/sts_packs/EdenStS1.1.zip" \
  release/EdenStS*.zip \
  EdenStS*.zip; do
  if [[ -f "$cand" && "$cand" != "release/EdenStS${VERSION}.zip" ]]; then
    REF_EDEN="$cand"
    break
  fi
done

if [[ -n "$REF_EDEN" && -f "$XCI_FILE" ]]; then
  OUT_ZIP="release/EdenStS${VERSION}.zip"
  echo "Packing portable Eden bundle ${OUT_ZIP} from template $REF_EDEN..."
  python3 - "$REF_EDEN" "$XCI_FILE" "$OUT_ZIP" "$VERSION" <<'PY'
import re, sys, zipfile

ref_zip, xci_file, out_zip, ver = sys.argv[1:5]
new_xci_name = f"SlayTheSpire_Switch_v524288_mod{ver}.xci"

def clone_info(item, name):
    # Mirror the template's Windows-created entry metadata exactly (create_system=0, NTFS extra, versions, attrs)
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

with zipfile.ZipFile(ref_zip, "r") as zin, zipfile.ZipFile(out_zip, "w") as zout:
    zout.comment = zin.comment
    wrote_xci = False
    for item in zin.infolist():
        fn = item.filename
        if fn.startswith("EdenStS/game/") and fn.endswith(".xci"):
            if not wrote_xci:
                zi = clone_info(item, f"EdenStS/game/{new_xci_name}")
                zi.compress_type = zipfile.ZIP_STORED
                with open(xci_file, "rb") as xf:
                    zout.writestr(zi, xf.read(), compress_type=zipfile.ZIP_STORED)
                wrote_xci = True
            continue
        data = zin.read(fn)
        if fn == "EdenStS/eden/user/config/qt-config.ini":
            txt = data.decode("utf-8", errors="surrogateescape")
            txt = re.sub(r"SlayTheSpire_Switch_v524288_mod[0-9.]+\.xci", new_xci_name, txt)
            data = txt.encode("utf-8", errors="surrogateescape")
        zi = clone_info(item, fn)
        zout.writestr(zi, data, compress_type=zi.compress_type)
PY
  unzip -tq "${OUT_ZIP}"
  rm -f "$XCI_FILE"
fi
