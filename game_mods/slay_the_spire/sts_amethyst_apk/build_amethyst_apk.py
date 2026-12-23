#!/usr/bin/env python3
"""Build SlayTheAmethyst_v2.0.2_mod<VERSION>.apk:
  1. Compiles AscensionClimbQoL.jar (Java 8 ModTheSpire mod with @SpirePatch).
  2. Compiles BundledPayloadBootstrap.java -> classes4.dex (auto-installs desktop-1.0.jar & AscensionClimbQoL.jar).
  3. Patches StsApplication.onCreate() in classes.dex via baksmali/smali to invoke BundledPayloadBootstrap.installIfNeeded(ctx).
  4. Repacks SlayTheAmethyst-release-2.0.2.APK with patched classes.dex, classes4.dex,
     assets/bundled/desktop-1.0.jar (STORED), and assets/bundled/AscensionClimbQoL.jar (STORED).
  5. Runs official zipalign -p -f 4, apksigner (v1+v2+v3), and verifies the final APK.
"""
import hashlib
import json
import os
import re
import shutil
import struct
import subprocess
import tempfile
import zipfile

DIR = os.path.dirname(os.path.abspath(__file__))
SRC_APK = os.path.join(DIR, "SlayTheAmethyst-release-2.0.2.APK")
VANILLA_DESKTOP_JAR = os.path.join(DIR, "..", "slay_the_spire", "desktop-1.0.jar")
MTS_JAR = os.path.join(DIR, "ModTheSpire.jar")
APKTOOL_JAR = os.path.join(DIR, "apktool_3.0.3.jar")
OUT_DIR = os.path.join(DIR, "release")
KEY_DIR = "/home/chih/Workspace/git/games2/game_mods/common"

BUILD_TOOLS = "/home/chih/Android/Sdk/build-tools/36.1.0"
ANDROID_JAR = "/home/chih/Android/Sdk/platforms/android-36.1/android.jar"
JAVA_HOME = "/home/chih/Tools/android-studio/jbr"

ASSET_DESKTOP = "assets/bundled/desktop-1.0.jar"
ASSET_MOD = "assets/bundled/AscensionClimbQoL.jar"


def _java_env():
    env = os.environ.copy()
    env["JAVA_HOME"] = JAVA_HOME
    env["PATH"] = f"{JAVA_HOME}/bin:{env.get('PATH', '')}"
    return env


def ensure_keystore() -> str:
    ks = os.path.join(KEY_DIR, "mod_debug.keystore")
    if not os.path.exists(ks):
        os.makedirs(KEY_DIR, exist_ok=True)
        subprocess.run(
            [
                os.path.join(JAVA_HOME, "bin/keytool"),
                "-genkeypair", "-v",
                "-keystore", ks,
                "-storepass", "android",
                "-keypass", "android",
                "-alias", "gamemods",
                "-keyalg", "RSA",
                "-keysize", "2048",
                "-validity", "10000",
                "-dname", "CN=GameMods Debug, O=GameMods, C=US",
            ],
            check=True,
            env=_java_env(),
        )
    return ks


def build_mod_jar(tmp_dir: str, version: str) -> str:
    print("Building AscensionClimbQoL.jar (Java 8 ModTheSpire mod)...")
    cls_dir = os.path.join(tmp_dir, "mod_cls")
    os.makedirs(cls_dir, exist_ok=True)
    src_root = os.path.join(DIR, "src", "mod")
    java_files = [
        os.path.join(src_root, "sts", "amethystmod", "AscensionClimbQoL.java"),
        os.path.join(src_root, "sts", "amethystmod", "Patches.java"),
    ]
    subprocess.run(
        [
            os.path.join(JAVA_HOME, "bin/javac"),
            "-source", "8", "-target", "8", "-proc:none",
            "-cp", f"{VANILLA_DESKTOP_JAR}:{MTS_JAR}",
            "-d", cls_dir,
            *java_files,
        ],
        check=True,
        env=_java_env(),
    )

    mod_jar = os.path.join(tmp_dir, "AscensionClimbQoL.jar")
    meta = json.loads(open(os.path.join(src_root, "ModTheSpire.json"), "r", encoding="utf-8").read())
    meta["version"] = f"{version}.0" if version.count(".") == 1 else version

    with zipfile.ZipFile(mod_jar, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("ModTheSpire.json", json.dumps(meta, indent=2) + "\n")
        for root, _, files in os.walk(cls_dir):
            for fn in sorted(files):
                full = os.path.join(root, fn)
                rel = os.path.relpath(full, cls_dir)
                data = open(full, "rb").read()
                if fn.endswith(".class"):
                    magic, _, major = struct.unpack_from(">IHH", data, 0)
                    assert magic == 0xCAFEBABE and major == 52, f"Bad bytecode version in {rel}: major={major}"
                zf.writestr(rel, data)
    print(f"  Built {mod_jar} ({os.path.getsize(mod_jar):,} bytes, all classes Java 8 / major 52)")
    return mod_jar


def build_bootstrap_dex(tmp_dir: str, version: str) -> str:
    print("Building classes4.dex (BundledPayloadBootstrap)...")
    src_orig = open(
        os.path.join(DIR, "src", "bootstrap", "io", "stamethyst", "BundledPayloadBootstrap.java"),
        "r",
        encoding="utf-8",
    ).read()
    src_patched = re.sub(
        r'public static final String BUNDLE_VERSION = "[^"]+";',
        f'public static final String BUNDLE_VERSION = "{version}";',
        src_orig,
    )
    bs_src_dir = os.path.join(tmp_dir, "bs_src", "io", "stamethyst")
    bs_cls_dir = os.path.join(tmp_dir, "bs_cls")
    bs_dex_dir = os.path.join(tmp_dir, "bs_dex")
    os.makedirs(bs_src_dir, exist_ok=True)
    os.makedirs(bs_cls_dir, exist_ok=True)
    os.makedirs(bs_dex_dir, exist_ok=True)

    bs_java = os.path.join(bs_src_dir, "BundledPayloadBootstrap.java")
    with open(bs_java, "w", encoding="utf-8") as f:
        f.write(src_patched)

    subprocess.run(
        [
            os.path.join(JAVA_HOME, "bin/javac"),
            "-source", "8", "-target", "8",
            "-cp", ANDROID_JAR,
            "-d", bs_cls_dir,
            bs_java,
        ],
        check=True,
        env=_java_env(),
    )
    class_files = []
    for root, _, files in os.walk(bs_cls_dir):
        for fn in sorted(files):
            if fn.endswith(".class"):
                class_files.append(os.path.join(root, fn))
    subprocess.run(
        [
            os.path.join(BUILD_TOOLS, "d8"),
            "--min-api", "26",
            "--lib", ANDROID_JAR,
            "--output", bs_dex_dir,
            *class_files,
        ],
        check=True,
        env=_java_env(),
    )
    dex_path = os.path.join(bs_dex_dir, "classes.dex")
    assert os.path.isfile(dex_path)
    print(f"  Built classes4.dex ({os.path.getsize(dex_path):,} bytes)")
    return dex_path


def patch_sts_application_dex(tmp_dir: str, src_apk: str) -> str:
    print("Patching StsApplication.onCreate() in classes.dex via apktool smali...")
    mini_apk = os.path.join(tmp_dir, "mini_dex1.apk")
    dec_dir = os.path.join(tmp_dir, "apktool_dec")
    rebuilt_mini = os.path.join(tmp_dir, "mini_rebuilt.apk")
    out_dex = os.path.join(tmp_dir, "patched_classes.dex")

    # Build a minimal zip containing only AndroidManifest.xml + classes.dex so apktool
    # disassembles & reassembles ONLY classes.dex (leaving classes2/3 & resources untouched).
    with zipfile.ZipFile(src_apk, "r") as zin, zipfile.ZipFile(mini_apk, "w") as zout:
        orig_dex_bytes = zin.read("classes.dex")
        zout.writestr("AndroidManifest.xml", zin.read("AndroidManifest.xml"))
        zout.writestr("classes.dex", orig_dex_bytes)

    java_bin = os.path.join(JAVA_HOME, "bin/java")
    subprocess.run(
        [java_bin, "-jar", APKTOOL_JAR, "d", "-f", "-r", "--no-assets", "-o", dec_dir, mini_apk],
        check=True,
        env=_java_env(),
    )

    app_smali = os.path.join(dec_dir, "smali", "io", "stamethyst", "StsApplication.smali")
    assert os.path.isfile(app_smali), f"Missing {app_smali}"
    txt = open(app_smali, "r", encoding="utf-8").read()

    # Locate the first getApplicationContext() + move-result-object in onCreate()
    # (BundledPayloadBootstrap.installIfNeeded checks isDefaultProcess(ctx) itself!)
    pat = re.compile(
        r"(invoke-virtual\s+\{[vp]\d+\},\s+Landroid/content/Context;->getApplicationContext\(\)Landroid/content/Context;(?:\s*(?:\.line[^\n]*\n|\n))*\s*move-result-object\s+([vp]\d+))"
    )
    m = pat.search(txt)
    assert m is not None, "Could not locate getApplicationContext() in StsApplication.smali!"
    ctx_reg = m.group(2)
    hook_call = (
        f"invoke-static {{{ctx_reg}}}, "
        f"Lio/stamethyst/BundledPayloadBootstrap;->installIfNeeded(Landroid/content/Context;)V"
    )
    assert "BundledPayloadBootstrap" not in txt, "StsApplication.smali already patched!"
    new_txt = txt[: m.end()] + "\n\n    " + hook_call + txt[m.end() :]
    with open(app_smali, "w", encoding="utf-8") as f:
        f.write(new_txt)

    subprocess.run(
        [java_bin, "-jar", APKTOOL_JAR, "b", "-f", "-o", rebuilt_mini, dec_dir],
        check=True,
        env=_java_env(),
    )
    with zipfile.ZipFile(rebuilt_mini, "r") as zr:
        patched_bytes = zr.read("classes.dex")
    with open(out_dex, "wb") as f:
        f.write(patched_bytes)
    print(f"  Patched classes.dex ({len(orig_dex_bytes):,} -> {len(patched_bytes):,} bytes, hook reg={ctx_reg})")
    return out_dex


def is_sig_file(name: str) -> bool:
    if not name.startswith("META-INF/"):
        return False
    base = name[len("META-INF/"):]
    if "/" in base:
        return False
    return base == "MANIFEST.MF" or base.endswith((".SF", ".RSA", ".DSA", ".EC"))


def main():
    assert os.path.isfile(SRC_APK), f"Missing {SRC_APK}"
    assert os.path.isfile(VANILLA_DESKTOP_JAR), f"Missing {VANILLA_DESKTOP_JAR}"
    assert os.path.isfile(MTS_JAR), f"Missing {MTS_JAR}"
    assert os.path.isfile(APKTOOL_JAR), f"Missing {APKTOOL_JAR}"

    version = open(os.path.join(DIR, "VERSION"), "r", encoding="utf-8").read().strip()
    os.makedirs(OUT_DIR, exist_ok=True)
    signed_apk = os.path.join(OUT_DIR, f"SlayTheAmethyst_v2.0.2_mod{version}.apk")
    buf_size = 4 * 1024 * 1024

    with tempfile.TemporaryDirectory(prefix="amethyst_build_") as tmp_dir:
        mod_jar = build_mod_jar(tmp_dir, version)
        classes4_dex = build_bootstrap_dex(tmp_dir, version)

        patched_classes_dex = patch_sts_application_dex(tmp_dir, SRC_APK)

        raw_apk = os.path.join(tmp_dir, "raw.apk")
        aligned_apk = os.path.join(tmp_dir, "aligned.apk")

        print("Repacking SlayTheAmethyst APK with bundled desktop-1.0.jar & AscensionClimbQoL.jar...")
        with zipfile.ZipFile(SRC_APK, "r") as zin, zipfile.ZipFile(raw_apk, "w") as zout:
            for item in zin.infolist():
                if is_sig_file(item.filename):
                    continue
                if item.filename in ("classes.dex", "classes4.dex", ASSET_DESKTOP, ASSET_MOD):
                    continue
                zi = zipfile.ZipInfo(item.filename, date_time=item.date_time)
                zi.compress_type = item.compress_type
                zi.external_attr = item.external_attr
                with zin.open(item, "r") as sf, zout.open(zi, "w") as df:
                    shutil.copyfileobj(sf, df, buf_size)

            # Write patched classes.dex & new classes4.dex (DEFLATED, matching original classes.dex)
            for dex_name, dex_path in (("classes.dex", patched_classes_dex), ("classes4.dex", classes4_dex)):
                zi = zipfile.ZipInfo(dex_name, date_time=(2026, 12, 21, 0, 0, 0))
                zi.compress_type = zipfile.ZIP_DEFLATED
                with open(dex_path, "rb") as sf, zout.open(zi, "w") as df:
                    shutil.copyfileobj(sf, df, buf_size)

            # Embed bundled JARs uncompressed (ZIP_STORED) for fast AssetManager copy & zero double-compression
            for asset_name, src_path in ((ASSET_DESKTOP, VANILLA_DESKTOP_JAR), (ASSET_MOD, mod_jar)):
                zi = zipfile.ZipInfo(asset_name, date_time=(2026, 12, 21, 0, 0, 0))
                zi.compress_type = zipfile.ZIP_STORED
                with open(src_path, "rb") as sf, zout.open(zi, "w") as df:
                    shutil.copyfileobj(sf, df, buf_size)

        print("Running official zipalign -p -f 4...")
        subprocess.run([os.path.join(BUILD_TOOLS, "zipalign"), "-p", "-f", "4", raw_apk, aligned_apk], check=True)
        os.remove(raw_apk)

        print("Signing with official apksigner (v1 + v2 + v3)...")
        ks = ensure_keystore()
        subprocess.run(
            [
                os.path.join(BUILD_TOOLS, "apksigner"),
                "-JXmx512M",
                "sign",
                "--ks", ks,
                "--ks-pass", "pass:android",
                "--key-pass", "pass:android",
                "--ks-key-alias", "gamemods",
                "--v1-signing-enabled", "true",
                "--v2-signing-enabled", "true",
                "--v3-signing-enabled", "true",
                "--v4-signing-enabled", "false",
                "--out", signed_apk,
                aligned_apk,
            ],
            check=True,
            env=_java_env(),
        )
        os.remove(aligned_apk)

        print("Verifying zipalign -c 4...")
        subprocess.run([os.path.join(BUILD_TOOLS, "zipalign"), "-c", "4", signed_apk], check=True)

        print("Verifying with apksigner verify --verbose...")
        subprocess.run(
            [os.path.join(BUILD_TOOLS, "apksigner"), "-JXmx512M", "verify", "--verbose", signed_apk],
            check=True,
            env=_java_env(),
        )

        # Read-back verification
        exp_desktop_sha = hashlib.sha256(open(VANILLA_DESKTOP_JAR, "rb").read()).hexdigest()
        exp_mod_sha = hashlib.sha256(open(mod_jar, "rb").read()).hexdigest()
        with zipfile.ZipFile(signed_apk, "r") as zout:
            assert zout.getinfo(ASSET_DESKTOP).compress_type == zipfile.ZIP_STORED
            assert zout.getinfo(ASSET_MOD).compress_type == zipfile.ZIP_STORED
            rb_dex1 = zout.read("classes.dex")
            rb_dex4 = zout.read("classes4.dex")
            assert b"BundledPayloadBootstrap" in rb_dex1 and b"BundledPayloadBootstrap" in rb_dex4
            rb_desktop_sha = hashlib.sha256(zout.read(ASSET_DESKTOP)).hexdigest()
            rb_mod_sha = hashlib.sha256(zout.read(ASSET_MOD)).hexdigest()
            assert rb_desktop_sha == exp_desktop_sha
            assert rb_mod_sha == exp_mod_sha
        print(f"Verified read-back desktop-1.0.jar SHA-256     : {rb_desktop_sha}")
        print(f"Verified read-back AscensionClimbQoL.jar SHA   : {rb_mod_sha}")
        print(f"Done! Wrote: {signed_apk} ({os.path.getsize(signed_apk):,} bytes)")


if __name__ == "__main__":
    main()
