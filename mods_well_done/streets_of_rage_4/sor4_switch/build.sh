#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

VERSION="$(tr -d '[:space:]' < VERSION)"
PACK_ONLY=0
PATCH_ARGS=()
for arg in "$@"; do
  if [[ "$arg" == "--pack-only" ]]; then
    PACK_ONLY=1
  else
    PATCH_ARGS+=("$arg")
  fi
done

if [[ "$PACK_ONLY" -eq 0 ]]; then
  python3 patch_sor4_switch.py "${PATCH_ARGS[@]}"
fi

XCI_FILE="release/StreetsOfRage4_Switch_v458752_DLC_mod${VERSION}.xci"

# Pack portable Eden bundle into release/ (preferred emulator zip output per AGENTS.md)
OUT_ZIP="release/SoR4_${VERSION}.zip"
REF_EDEN=""
for cand in \
  ../../slay_the_spire/sts_switch/release/EdenStS*.zip \
  release/SoR4_*.zip \
  release/EdenSoR4*.zip; do
  if [[ -f "$cand" && "$cand" != "$OUT_ZIP" ]]; then
    REF_EDEN="$cand"
    break
  fi
done

if [[ -n "$REF_EDEN" && -f "$XCI_FILE" ]]; then
  echo "Packing portable Eden bundle ${OUT_ZIP} from template $REF_EDEN..."
  python3 - "$REF_EDEN" "$XCI_FILE" "$OUT_ZIP" "$VERSION" <<'PY'
import os, re, sys, zipfile

ref_zip, xci_file, out_zip, ver = sys.argv[1:5]
new_xci_name = f"StreetsOfRage4_Switch_v458752_DLC_mod{ver}.xci"

SKIP_SUBSTRS = (
    "010026300ba4a000",
    "01001b300b9be000",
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
    wrote_xci = False
    for item in zin.infolist():
        fn = item.filename
        if any(s in fn.lower() for s in SKIP_SUBSTRS):
            continue
        new_fn = fn.replace("EdenStS/", "EdenSoR4/", 1) if fn.startswith("EdenStS/") else fn
        if fn.startswith("EdenStS/game/") and fn.endswith(".xci"):
            if not wrote_xci:
                zi = clone_info(item, f"EdenSoR4/game/{new_xci_name}")
                zi.compress_type = zipfile.ZIP_STORED
                zi.file_size = os.path.getsize(xci_file)
                # Stream 4GB XCI into zip without loading into RAM
                with open(xci_file, "rb") as xf, zout.open(zi, "w", force_zip64=True) as zf:
                    while True:
                        buf = xf.read(8 * 1024 * 1024)
                        if not buf:
                            break
                        zf.write(buf)
                wrote_xci = True
            continue
        data = zin.read(fn)
        if fn == "EdenStS/eden/user/config/qt-config.ini":
            txt = data.decode("utf-8", errors="surrogateescape")
            txt = txt.replace("EdenStS", "EdenSoR4")
            txt = re.sub(r"SlayTheSpire_Switch_v524288_mod[0-9.]+\.xci", new_xci_name, txt)
            data = txt.encode("utf-8", errors="surrogateescape")
        zi = clone_info(item, new_fn)
        zout.writestr(zi, data, compress_type=zi.compress_type)
    assert wrote_xci, "Template zip did not contain a game/*.xci slot!"
print(f"Wrote portable Eden bundle: {out_zip} ({os.path.getsize(out_zip) / 1048576:.2f} MiB)")
PY
  unzip -tq "${OUT_ZIP}"
  rm -f "$XCI_FILE"
fi
