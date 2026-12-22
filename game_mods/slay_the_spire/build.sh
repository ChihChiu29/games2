#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
JDK="/home/chih/.jdks/jdk-21.0.13.1+2/bin"
VERSION="$(tr -d '[:space:]' < VERSION)"
mkdir -p build release cache/arm64_natives

# Sync MOD_VERSION in GoldMod.java from VERSION file
sed -i -E "s/(public static final String MOD_VERSION = \")[^\"]+(\";)/\1${VERSION}\2/" src/sts/GoldMod.java

"$JDK/javac" --release 8 -cp desktop-1.0.jar -d build src/sts/GoldMod.java
mkdir -p build/mac_compat
"$JDK/javac" --release 8 -cp desktop-1.0.jar -d build/mac_compat \
    src/mac_compat/com/badlogic/gdx/graphics/g2d/Gdx2DPixmap.java \
    src/mac_compat/com/codedisaster/steamworks/SteamUtils.java
python3 make_patcher.py

if [ -f desktop-1.0.jar ]; then
    TMP_JAR="build/desktop-${VERSION}.jar"
    cp desktop-1.0.jar "$TMP_JAR"
    python3 patch_sts_jar.py "$TMP_JAR"
    rm -f "${TMP_JAR}.bak"

    # Find reference portable zip for base files (Windows jre/, preferences/, config.json, etc.)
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
        # Ensure native macOS ARM64 JRE (Azul Zulu 8 aarch64) and ARM64 native libs are cached
        MAC_JRE_TAR="cache/jre-mac-arm64.tar.gz"
        if [ ! -f "$MAC_JRE_TAR" ]; then
            echo "Downloading Azul Zulu 8 macOS ARM64 JRE..."
            curl -fSL "https://cdn.azul.com/zulu/bin/zulu8.98.0.201-ca-jre8.0.514-macosx_aarch64.tar.gz" -o "$MAC_JRE_TAR"
        fi
        NATIVES_DIR="cache/arm64_natives"
        [ -f "$NATIVES_DIR/gdx-natives.jar" ] || curl -fSL "https://repo1.maven.org/maven2/com/badlogicgames/gdx/gdx-platform/1.12.1/gdx-platform-1.12.1-natives-desktop.jar" -o "$NATIVES_DIR/gdx-natives.jar"
        [ -f "$NATIVES_DIR/gdx-1.12.1.jar" ] || curl -fSL "https://repo1.maven.org/maven2/com/badlogicgames/gdx/gdx/1.12.1/gdx-1.12.1.jar" -o "$NATIVES_DIR/gdx-1.12.1.jar"
        [ -f "$NATIVES_DIR/gdx-freetype-natives.jar" ] || curl -fSL "https://repo1.maven.org/maven2/com/badlogicgames/gdx/gdx-freetype-platform/1.12.1/gdx-freetype-platform-1.12.1-natives-desktop.jar" -o "$NATIVES_DIR/gdx-freetype-natives.jar"
        [ -f "$NATIVES_DIR/jna.jar" ] || curl -fSL "https://repo1.maven.org/maven2/net/java/dev/jna/jna/5.14.0/jna-5.14.0.jar" -o "$NATIVES_DIR/jna.jar"
        [ -f "$NATIVES_DIR/lwjgl-natives-osx.jar" ] || curl -fSL "https://github.com/MinecraftMachina/lwjgl/releases/download/2.9.4-20150209-mmachina.2/lwjgl-platform-2.9.4-nightly-20150209-natives-osx.jar" -o "$NATIVES_DIR/lwjgl-natives-osx.jar"
        [ -f "$NATIVES_DIR/jinput-natives-osx.jar" ] || curl -fSL "https://github.com/r58Playz/jinput-m1/raw/main/plugins/OSX/bin/jinput-platform-2.0.5.jar" -o "$NATIVES_DIR/jinput-natives-osx.jar"

        # 1) Pack "p" series: Windows/Linux x86_64 portable zip (StSv234p<VERSION>.zip)
        OUT_P_ZIP="release/StSv234p${VERSION}.zip"
        python3 - "$REF_ZIP" "$TMP_JAR" "sts_cheat.ini" "$OUT_P_ZIP" "$VERSION" <<'PY'
import json, os, stat, sys, time, zipfile

ref_zip, out_jar, ini_path, out_zip, ver = sys.argv[1:6]
prefix = f"StSv234p{ver}/"
tmp_zip = out_zip + ".tmp"

with zipfile.ZipFile(ref_zip, "r") as zin, zipfile.ZipFile(tmp_zip, "w") as zout:
    old_prefix = zin.namelist()[0].split("/")[0] + "/"
    for item in zin.infolist():
        rel = item.filename[len(old_prefix):] if item.filename.startswith(old_prefix) else item.filename
        if rel.startswith("desktop-") and rel.endswith(".jar"):
            continue
        if rel in ("start.bat", "start.sh", "start.command", "sts_cheat.ini", "sts_cheat.log"):
            continue
        if rel == "jre-mac/" or rel.startswith("jre-mac/"):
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
        zi.create_system = 3
        if (item.external_attr >> 16) == 0:
            dos_attr = item.external_attr & 0xFFFF
            if item.is_dir() or rel.endswith("/"):
                zi.external_attr = ((stat.S_IFDIR | 0o755) << 16) | (dos_attr or 0x10)
            else:
                zi.external_attr = ((stat.S_IFREG | 0o644) << 16) | dos_attr
        else:
            zi.external_attr = item.external_attr
        zout.writestr(zi, raw, compress_type=zi.compress_type)

    zout.write(out_jar, prefix + f"desktop-{ver}.jar", compress_type=zipfile.ZIP_DEFLATED)
    zout.write(ini_path, prefix + "sts_cheat.ini", compress_type=zipfile.ZIP_DEFLATED)

    bat = (
        "@echo off\r\n"
        "cd /d \"%~dp0\"\r\n"
        f".\\jre\\bin\\java.exe -Xmx1G -Dsun.java2d.dpiaware=true -jar desktop-{ver}.jar\r\n"
    )
    zi_bat = zipfile.ZipInfo(prefix + "start.bat", date_time=time.localtime()[:6])
    zi_bat.create_system = 3
    zi_bat.external_attr = (stat.S_IFREG | 0o644) << 16
    zout.writestr(zi_bat, bat.encode("utf-8"), compress_type=zipfile.ZIP_DEFLATED)

os.replace(tmp_zip, out_zip)
print(f"Packed Windows/Linux x86 zip: {out_zip} ({os.path.getsize(out_zip):,} bytes)")
PY

        # 2) Build dual-platform (Windows + native macOS ARM64) jar & pack "D" series (StSv234D<VERSION>.zip, ZERO Rosetta 2)
        TMP_MAC_JAR="build/desktop-${VERSION}-arm64.jar"
        OUT_D_ZIP="release/StSv234D${VERSION}.zip"
        python3 - "$REF_ZIP" "$TMP_JAR" "$TMP_MAC_JAR" "$NATIVES_DIR" "sts_cheat.ini" "$MAC_JRE_TAR" "$OUT_D_ZIP" "$VERSION" <<'PY'
import json, os, stat, sys, tarfile, time, zipfile

ref_zip, in_jar, mac_jar, natives_dir, ini_path, mac_jre_tar, out_zip, ver = sys.argv[1:9]

def read_jar_entry(jar_path, entry_name):
    with zipfile.ZipFile(jar_path, "r") as z:
        return z.read(entry_name)

# Prepare native libGDX 1.12.1 (all desktop OSes: Windows, Linux x64, macOS ARM64) + ARM64 LWJGL/JInput/JNA replacements
gdx_win32 = read_jar_entry(os.path.join(natives_dir, "gdx-natives.jar"), "gdx.dll")
gdx_win64 = read_jar_entry(os.path.join(natives_dir, "gdx-natives.jar"), "gdx64.dll")
gdx_lin64 = read_jar_entry(os.path.join(natives_dir, "gdx-natives.jar"), "libgdx64.so")
gdx_arm64 = read_jar_entry(os.path.join(natives_dir, "gdx-natives.jar"), "libgdxarm64.dylib")
gdx_matrix4 = read_jar_entry(os.path.join(natives_dir, "gdx-1.12.1.jar"), "com/badlogic/gdx/math/Matrix4.class")
gdx_2dpixmap = open("build/mac_compat/com/badlogic/gdx/graphics/g2d/Gdx2DPixmap.class", "rb").read()
steam_utils = open("build/mac_compat/com/codedisaster/steamworks/SteamUtils.class", "rb").read()
ft_win32 = read_jar_entry(os.path.join(natives_dir, "gdx-freetype-natives.jar"), "gdx-freetype.dll")
ft_win64 = read_jar_entry(os.path.join(natives_dir, "gdx-freetype-natives.jar"), "gdx-freetype64.dll")
ft_lin64 = read_jar_entry(os.path.join(natives_dir, "gdx-freetype-natives.jar"), "libgdx-freetype64.so")
freetype_arm64 = read_jar_entry(os.path.join(natives_dir, "gdx-freetype-natives.jar"), "libgdx-freetypearm64.dylib")
lwjgl_arm64 = read_jar_entry(os.path.join(natives_dir, "lwjgl-natives-osx.jar"), "liblwjgl.dylib")
openal_arm64 = read_jar_entry(os.path.join(natives_dir, "lwjgl-natives-osx.jar"), "openal.dylib")
jinput_arm64 = read_jar_entry(os.path.join(natives_dir, "jinput-natives-osx.jar"), "libjinput-osx.jnilib")
jna_arm64 = read_jar_entry(os.path.join(natives_dir, "jna.jar"), "com/sun/jna/darwin-aarch64/libjnidispatch.jnilib")

# Note: libGDX 1.9.5 SharedLibraryLoader sets is64Bit=false on os.arch=aarch64,
# so it loads libgdx.dylib & libgdx-freetype.dylib (not *64.dylib). Populate both names.
# Also update Windows/Linux gdx & gdx-freetype natives to 1.12.1 so all platforms match Gdx2DPixmap's 1.12.1 JNI ABI.
replacements = {
    "gdx.dll": gdx_win32,
    "gdx64.dll": gdx_win64,
    "libgdx64.so": gdx_lin64,
    "libgdx.dylib": gdx_arm64,
    "libgdx64.dylib": gdx_arm64,
    "com/badlogic/gdx/math/Matrix4.class": gdx_matrix4,
    "com/badlogic/gdx/graphics/g2d/Gdx2DPixmap.class": gdx_2dpixmap,
    "com/codedisaster/steamworks/SteamUtils.class": steam_utils,
    "gdx-freetype.dll": ft_win32,
    "gdx-freetype64.dll": ft_win64,
    "libgdx-freetype64.so": ft_lin64,
    "libgdx-freetype.dylib": freetype_arm64,
    "libgdx-freetype64.dylib": freetype_arm64,
    "liblwjgl.dylib": lwjgl_arm64,
    "openal.dylib": openal_arm64,
    "libjinput-osx.jnilib": jinput_arm64,
    "com/sun/jna/darwin/libjnidispatch.jnilib": jna_arm64,
}
# Remove x86_64-only libsteamworks4j.dylib so SteamSharedLibraryLoader throws IOException -> SteamException
# (caught cleanly by SteamIntegration.<init>) instead of uncaught UnsatisfiedLinkError.
removals = {"libsteamworks4j.dylib"}

seen_replaced = set()
with zipfile.ZipFile(in_jar, "r") as zin, zipfile.ZipFile(mac_jar, "w") as zout:
    for item in zin.infolist():
        if item.filename in removals:
            continue
        if item.filename in replacements:
            if item.filename in seen_replaced:
                continue
            seen_replaced.add(item.filename)
            zout.writestr(item.filename, replacements[item.filename], compress_type=zipfile.ZIP_DEFLATED)
        else:
            zout.writestr(item, zin.read(item.filename), compress_type=item.compress_type)

assert seen_replaced == set(replacements.keys()), f"Missing replacements: {set(replacements.keys()) - seen_replaced}"

prefix = f"StSv234D{ver}/"
tmp_zip = out_zip + ".tmp"

with zipfile.ZipFile(ref_zip, "r") as zin, zipfile.ZipFile(tmp_zip, "w") as zout:
    old_prefix = zin.namelist()[0].split("/")[0] + "/"
    for item in zin.infolist():
        rel = item.filename[len(old_prefix):] if item.filename.startswith(old_prefix) else item.filename
        # Keep Windows jre/ and _Redist/ so StSv234D runs on BOTH Windows (start.bat) and Apple Silicon macOS (start.command / start.sh)
        if rel.startswith("desktop-") and rel.endswith(".jar"):
            continue
        if rel in ("start.bat", "start.sh", "start.command", "sts_cheat.ini", "sts_cheat.log"):
            continue
        if rel == "jre-mac/" or rel.startswith("jre-mac/"):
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
        zi.create_system = 3
        if (item.external_attr >> 16) == 0:
            dos_attr = item.external_attr & 0xFFFF
            if item.is_dir() or rel.endswith("/"):
                zi.external_attr = ((stat.S_IFDIR | 0o755) << 16) | (dos_attr or 0x10)
            else:
                zi.external_attr = ((stat.S_IFREG | 0o644) << 16) | dos_attr
        else:
            zi.external_attr = item.external_attr
        zout.writestr(zi, raw, compress_type=zi.compress_type)

    zout.write(mac_jar, prefix + f"desktop-{ver}.jar", compress_type=zipfile.ZIP_DEFLATED)
    zout.write(ini_path, prefix + "sts_cheat.ini", compress_type=zipfile.ZIP_DEFLATED)

    # Bundle Azul Zulu 8 macOS ARM64 JRE under jre-mac/
    with tarfile.open(mac_jre_tar, "r:gz") as tf:
        for m in tf.getmembers():
            parts = m.name.split("/", 1)
            rel_path = parts[1] if len(parts) > 1 else ""
            arcname = prefix + "jre-mac/" + rel_path
            dt = time.localtime(m.mtime)[:6]
            if dt[0] < 1980:
                dt = (2026, 1, 1, 0, 0, 0)
            if m.isdir():
                if not arcname.endswith("/"):
                    arcname += "/"
                zi = zipfile.ZipInfo(arcname, date_time=dt)
                zi.create_system = 3
                zi.external_attr = ((stat.S_IFDIR | (m.mode & 0o777)) << 16) | 0x10
                zout.writestr(zi, b"", compress_type=zipfile.ZIP_STORED)
            elif m.issym():
                zi = zipfile.ZipInfo(arcname, date_time=dt)
                zi.create_system = 3
                zi.external_attr = (stat.S_IFLNK | 0o777) << 16
                zout.writestr(zi, m.linkname.encode("utf-8"), compress_type=zipfile.ZIP_STORED)
            elif m.isfile():
                zi = zipfile.ZipInfo(arcname, date_time=dt)
                zi.create_system = 3
                zi.external_attr = (stat.S_IFREG | (m.mode & 0o777)) << 16
                data = tf.extractfile(m).read()
                zout.writestr(zi, data, compress_type=zipfile.ZIP_DEFLATED)

    bat = (
        "@echo off\r\n"
        "cd /d \"%~dp0\"\r\n"
        f".\\jre\\bin\\java.exe -Xmx1G -Dsun.java2d.dpiaware=true -jar desktop-{ver}.jar\r\n"
    )
    zi_bat = zipfile.ZipInfo(prefix + "start.bat", date_time=time.localtime()[:6])
    zi_bat.create_system = 3
    zi_bat.external_attr = (stat.S_IFREG | 0o644) << 16
    zout.writestr(zi_bat, bat.encode("utf-8"), compress_type=zipfile.ZIP_DEFLATED)

    sh = (
        "#!/usr/bin/env bash\n"
        "set -euo pipefail\n"
        "DIR=\"$(cd \"$(dirname \"$0\")\" && pwd)\"\n"
        "cd \"$DIR\"\n"
        "\n"
        "if [ \"$(uname -s)\" != \"Darwin\" ] || [ \"$(uname -m)\" != \"arm64\" ]; then\n"
        "    echo \"Warning: StSv234D is built natively for Apple Silicon macOS (arm64).\" >&2\n"
        "fi\n"
        "\n"
        "JAVA_BIN=\"$DIR/jre-mac/Contents/Home/bin/java\"\n"
        "if [ ! -f \"$JAVA_BIN\" ]; then\n"
        "    echo \"Error: bundled macOS ARM64 JRE not found at $JAVA_BIN\" >&2\n"
        "    exit 1\n"
        "fi\n"
        "\n"
        "# Clear macOS Gatekeeper quarantine if extracted from a downloaded zip\n"
        "if command -v xattr >/dev/null 2>&1; then\n"
        "    xattr -dr com.apple.quarantine \"$DIR/jre-mac\" 2>/dev/null || true\n"
        "fi\n"
        "chmod +x \"$JAVA_BIN\" 2>/dev/null || true\n"
        "\n"
        f"exec \"$JAVA_BIN\" -Xmx1G -Xdock:name=\"Slay the Spire\" -jar \"$DIR/desktop-{ver}.jar\" \"$@\"\n"
    )
    zi_sh = zipfile.ZipInfo(prefix + "start.sh", date_time=time.localtime()[:6])
    zi_sh.create_system = 3
    zi_sh.external_attr = (stat.S_IFREG | 0o755) << 16
    zout.writestr(zi_sh, sh.encode("utf-8"), compress_type=zipfile.ZIP_DEFLATED)

    cmd = (
        "#!/usr/bin/env bash\n"
        "set -euo pipefail\n"
        "DIR=\"$(cd \"$(dirname \"$0\")\" && pwd)\"\n"
        "chmod +x \"$DIR/start.sh\" 2>/dev/null || true\n"
        "exec \"$DIR/start.sh\" \"$@\"\n"
    )
    zi_cmd = zipfile.ZipInfo(prefix + "start.command", date_time=time.localtime()[:6])
    zi_cmd.create_system = 3
    zi_cmd.external_attr = (stat.S_IFREG | 0o755) << 16
    zout.writestr(zi_cmd, cmd.encode("utf-8"), compress_type=zipfile.ZIP_DEFLATED)

os.replace(tmp_zip, out_zip)
print(f"Packed dual Windows + native macOS ARM64 zip: {out_zip} ({os.path.getsize(out_zip):,} bytes)")
PY
        rm -f "$TMP_MAC_JAR"
    fi
    rm -f "$TMP_JAR"
fi

ls -lh release/
