#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
VERSION="$(tr -d '[:space:]' < "${SCRIPT_DIR}/VERSION")"
PYTHON="${PYTHON:-/home/chih/Workspace/venv/bin/python3}"
[[ -x "${PYTHON}" ]] || PYTHON="python3"
KEYS="${KEYS:-/home/chih/.local/share/eden/keys/prod.keys}"
ORIG_NSP="${ORIG_NSP:-${SCRIPT_DIR}/original/daifugou_orig.nsp}"
WORK_DIR="${SCRIPT_DIR}/work"
OUT_NSP="${WORK_DIR}/daifugou_switch_mod${VERSION}.nsp"
OUT_ZIP="${SCRIPT_DIR}/release/EdenDaifugou${VERSION}.zip"

if [[ ! -f "${ORIG_NSP}" ]]; then
  echo "ERROR: Original NSP not found at ${ORIG_NSP}" >&2
  exit 1
fi

# Locate portable Eden template zip
REF_EDEN=""
for cand in \
  "${SCRIPT_DIR}/../igs_collection/release/EdenIGS"*.zip \
  "${SCRIPT_DIR}/../slay_the_spire/sts_switch/release/EdenStS"*.zip \
  "${SCRIPT_DIR}/release/EdenDaifugou"*.zip; do
  if [[ -f "${cand}" && "${cand}" != "${OUT_ZIP}" ]]; then
    REF_EDEN="${cand}"
    break
  fi
done

mkdir -p "${WORK_DIR}" "${SCRIPT_DIR}/release"

# Fall back to prod.keys inside the Eden template if KEYS is not present locally
TMP_KEYS=""
if [[ ! -f "${KEYS}" ]]; then
  if [[ -n "${REF_EDEN}" ]]; then
    TMP_KEYS="${WORK_DIR}/prod.keys"
    "${PYTHON}" - "${REF_EDEN}" "${TMP_KEYS}" <<'PY'
import sys, zipfile
ref_zip, dst = sys.argv[1:3]
with zipfile.ZipFile(ref_zip, "r") as zf:
    match = [n for n in zf.namelist() if n.endswith("/eden/user/keys/prod.keys")]
    if not match:
        raise SystemExit("prod.keys not found inside template zip")
    with open(dst, "wb") as out:
        out.write(zf.read(match[0]))
PY
    KEYS="${TMP_KEYS}"
  else
    echo "ERROR: prod.keys not found at ${KEYS} and no Eden template zip available" >&2
    exit 1
  fi
fi

echo "=== Building Daifugou Switch Mod v${VERSION} ==="
"${PYTHON}" "${SCRIPT_DIR}/src/patch_daifugou.py" \
  --input "${ORIG_NSP}" \
  --output "${OUT_NSP}" \
  --keys "${KEYS}"

echo ""
echo "=== Verifying ${OUT_NSP} ==="
"${PYTHON}" "${SCRIPT_DIR}/src/verify_daifugou.py" \
  --orig "${ORIG_NSP}" \
  --patched "${OUT_NSP}" \
  --keys "${KEYS}"

if [[ -n "${TMP_KEYS}" ]]; then
  rm -f "${TMP_KEYS}"
fi

if [[ -n "${REF_EDEN}" ]]; then
  echo ""
  echo "=== Packing portable Eden bundle ${OUT_ZIP} from template ${REF_EDEN} ==="
  "${PYTHON}" - "${REF_EDEN}" "${OUT_NSP}" "${OUT_ZIP}" "${VERSION}" <<'PY'
import os, re, sys, zipfile

ref_zip, nsp_file, out_zip, ver = sys.argv[1:5]
new_root = "EdenDaifugou"
new_rom_name = f"daifugou_switch_mod{ver}.nsp"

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
                zi.file_size = os.path.getsize(nsp_file)
                with open(nsp_file, "rb") as rf, zout.open(zi, "w", force_zip64=True) as zf:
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
                r"(?:[A-Za-z0-9_]+_Switch_[A-Za-z0-9_.-]+\.xci|daifugou_switch_mod[0-9.]+\.nsp)",
                new_rom_name,
                txt,
            )
            # Default to Handheld mode (720p) so Windows mouse-as-touch matches Switch 1280x720 touch coords
            txt = re.sub(r"(?m)^use_docked_mode\\default=true(\r?)$", r"use_docked_mode\\default=false\1", txt)
            txt = re.sub(r"(?m)^use_docked_mode=true(\r?)$", r"use_docked_mode=false\1", txt)
            txt = re.sub(r"(?m)^use_docked_mode=1(\r?)$", r"use_docked_mode=0\1", txt)
            data = txt.encode("utf-8", errors="surrogateescape")
        zi = clone_info(item, new_fn)
        zout.writestr(zi, data, compress_type=zi.compress_type)
    assert wrote_rom, "Template zip did not contain a game/*.xci or game/*.nsp slot!"
print(f"Wrote portable Eden bundle: {out_zip} ({os.path.getsize(out_zip) / 1048576:.2f} MiB)")
PY
  unzip -tq "${OUT_ZIP}"
  echo "Verified ZIP integrity: ${OUT_ZIP}"
  # Keep release/ containing ONLY the current portable Eden .zip bundle
  rm -f "${SCRIPT_DIR}/release/"*.nsp
  for old_zip in "${SCRIPT_DIR}/release/EdenDaifugou"*.zip; do
    if [[ -f "${old_zip}" && "${old_zip}" != "${OUT_ZIP}" ]]; then
      rm -f "${old_zip}"
    fi
  done
else
  echo "WARNING: No Eden template zip found; copying standalone NSP to release/." >&2
  rm -f "${SCRIPT_DIR}/release/"*.nsp
  cp "${OUT_NSP}" "${SCRIPT_DIR}/release/daifugou_switch_mod${VERSION}.nsp"
fi
