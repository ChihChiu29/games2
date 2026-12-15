#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
JDK="/home/chih/.jdks/jdk-21.0.13.1+2/bin"
VERSION="$(tr -d '[:space:]' < VERSION)"
mkdir -p build release

# Sync MOD_VERSION in GoldMod.java from VERSION file
sed -i -E "s/(public static final String MOD_VERSION = \")[^\"]+(\";)/\1${VERSION}\2/" src/sts/GoldMod.java

"$JDK/javac" --release 8 -cp desktop-1.0.jar -d build src/sts/GoldMod.java
python3 make_patcher.py

if [ -f desktop-1.0.jar ]; then
    TMP_JAR="build/desktop-${VERSION}.jar"
    cp desktop-1.0.jar "$TMP_JAR"
    python3 patch_sts_jar.py "$TMP_JAR"
    rm -f "${TMP_JAR}.bak"

    # Repack release/StSv234p<VERSION>.zip (PC release keeps only the portable zip, no loose .jar)
    REF_ZIP=""
    for cand in \
        "/home/chih/.gemini/antigravity-cli/brain/74dbc784-c681-4742-9a59-9fe4ede221d5/scratch/StSv234p1.3.zip" \
        "/home/chih/.gemini/antigravity-cli/brain/74dbc784-c681-4742-9a59-9fe4ede221d5/scratch/sts_packs/StSv234p1.3.zip" \
        release/StSv234p*.zip; do
        if [[ -f "$cand" && "$cand" != "release/StSv234p${VERSION}.zip" && "$cand" != *_MTS.zip ]]; then
            REF_ZIP="$cand"
            break
        fi
    done

    if [ -n "$REF_ZIP" ]; then
        OUT_ZIP="release/StSv234p${VERSION}.zip"
        python3 - "$REF_ZIP" "$TMP_JAR" "sts_cheat.ini" "$OUT_ZIP" "$VERSION" <<'PY'
import json, os, sys, zipfile

ref_zip, out_jar, ini_path, out_zip, ver = sys.argv[1:6]
prefix = f"StSv234p{ver}/"
tmp_zip = out_zip + ".tmp"

with zipfile.ZipFile(ref_zip, "r") as zin, zipfile.ZipFile(tmp_zip, "w") as zout:
    old_prefix = zin.namelist()[0].split("/")[0] + "/"
    for item in zin.infolist():
        rel = item.filename[len(old_prefix):] if item.filename.startswith(old_prefix) else item.filename
        if rel.startswith("desktop-") and rel.endswith(".jar"):
            continue
        if rel in ("start.bat", "sts_cheat.ini", "sts_cheat.log"):
            continue
        raw = zin.read(item.filename)
        if rel == "config.json":
            try:
                cfg = json.loads(raw.decode("utf-8"))
                cfg["classPath"] = [f"desktop-{ver}.jar"]
                raw = (json.dumps(cfg, indent=2) + "\n").encode("utf-8")
            except Exception:
                pass
        zi = zipfile.ZipInfo(prefix + rel, date_time=item.date_time)
        zi.compress_type = item.compress_type
        zi.external_attr = item.external_attr
        zout.writestr(zi, raw, compress_type=zi.compress_type)

    zout.write(out_jar, prefix + f"desktop-{ver}.jar", compress_type=zipfile.ZIP_DEFLATED)
    zout.write(ini_path, prefix + "sts_cheat.ini", compress_type=zipfile.ZIP_DEFLATED)
    bat = (
        "@echo off\r\n"
        "cd /d \"%~dp0\"\r\n"
        f".\\jre\\bin\\java.exe -Xmx1G -Dsun.java2d.dpiaware=true -jar desktop-{ver}.jar\r\n"
    )
    zout.writestr(prefix + "start.bat", bat, compress_type=zipfile.ZIP_DEFLATED)

os.replace(tmp_zip, out_zip)
print(f"Packed portable Windows zip: {out_zip} ({os.path.getsize(out_zip):,} bytes)")
PY
    fi
    rm -f "$TMP_JAR"
fi

ls -lh release/
