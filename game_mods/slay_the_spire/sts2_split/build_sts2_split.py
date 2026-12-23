#!/usr/bin/env python3
"""Build SlayTheSpire2_v0.111.0_split<VERSION>.apk:
  1. Extracts vanilla sts2.dll (from STS2-v0.111.0-full-apkvision.apk) + GodotSharp.dll & 0Harmony.dll
     (from sts2-re-v0.1.15-importer.apk) as compile-time references.
  2. Compiles standalone Harmony mod AscensionClimbQoL.dll (net9.0).
  3. Compiles BundledModBootstrap.java -> classes21.dex (auto-installs AscensionClimbQoL.{json,dll}
     into <filesDir>/mods/AscensionClimbQoL/ and enables mod_settings.mods_enabled on first launch).
  4. Patches Sts2Application.onCreate() in classes11.dex via apktool smali to invoke BundledModBootstrap.
  5. Repacks official Sts2MobileLauncher v0.1.15 with 100% UNTOUCHED vanilla assets/payload/SlayTheSpire2.zip
     (STORED), assets/bundled_mods/AscensionClimbQoL/AscensionClimbQoL.{json,dll}, patched classes11.dex,
     and classes21.dex.
  6. Runs official zipalign -p -f 4, apksigner (v1+v2+v3), and verifies the final APK.
"""
import hashlib
import io
import json
import os
import re
import shutil
import subprocess
import tempfile
import zipfile

DIR = os.path.dirname(os.path.abspath(__file__))
SHELL_APK = os.path.abspath(os.path.join(DIR, "..", "sts2_apk", "sts2-re-v0.1.15-importer.apk"))
PAYLOAD_SRC_APK = os.path.abspath(os.path.join(DIR, "..", "sts2_apk", "STS2-v0.111.0-full-apkvision.apk"))
APKTOOL_JAR = os.path.abspath(os.path.join(DIR, "..", "sts_amethyst_apk", "apktool_3.0.3.jar"))
OUT_DIR = os.path.join(DIR, "release")
KEY_DIR = "/home/chih/Workspace/git/games2/game_mods/common"

BUILD_TOOLS = "/home/chih/Android/Sdk/build-tools/36.1.0"
ANDROID_JAR = "/home/chih/Android/Sdk/platforms/android-36.1/android.jar"
JAVA_HOME = "/home/chih/Tools/android-studio/jbr"
DOTNET_BIN = "/home/chih/.dotnet/dotnet"

PAYLOAD_ASSET = "assets/payload/SlayTheSpire2.zip"
MOD_ASSET_JSON = "assets/bundled_mods/AscensionClimbQoL/AscensionClimbQoL.json"
MOD_ASSET_DLL = "assets/bundled_mods/AscensionClimbQoL/AscensionClimbQoL.dll"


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


def build_harmony_mod_dll(tmp_dir: str, version: str) -> tuple[str, bytes]:
    print("Extracting compile references (sts2.dll, GodotSharp.dll, 0Harmony.dll)...")
    refs_dir = os.path.join(tmp_dir, "refs")
    os.makedirs(refs_dir, exist_ok=True)

    with zipfile.ZipFile(SHELL_APK, "r") as zs:
        for dll in ("GodotSharp.dll", "0Harmony.dll"):
            with open(os.path.join(refs_dir, dll), "wb") as f:
                f.write(zs.read(f"assets/dotnet_bcl/{dll}"))

    with zipfile.ZipFile(PAYLOAD_SRC_APK, "r") as zp:
        payload_bytes = zp.read(PAYLOAD_ASSET)
    with zipfile.ZipFile(io.BytesIO(payload_bytes), "r") as zpay:
        sts2_entry = [n for n in zpay.namelist() if n.endswith("sts2.dll")][0]
        sts2_bytes = zpay.read(sts2_entry)
        with open(os.path.join(refs_dir, "sts2.dll"), "wb") as f:
            f.write(sts2_bytes)
    print(f"  Vanilla {sts2_entry} SHA-256: {hashlib.sha256(sts2_bytes).hexdigest()}")

    print("Building standalone Harmony mod AscensionClimbQoL.dll (net9.0)...")
    mod_proj = os.path.join(DIR, "src", "mod", "AscensionClimbQoL.csproj")
    mod_out = os.path.join(tmp_dir, "mod_out")
    os.makedirs(mod_out, exist_ok=True)

    # Sync ModVersion in ModEntry.cs temporarily via build dir or directly in place
    mod_entry_path = os.path.join(DIR, "src", "mod", "ModEntry.cs")
    semver = f"{version}.0" if version.count(".") == 1 else version
    me_txt = open(mod_entry_path, "r", encoding="utf-8").read()
    me_new = re.sub(r'public const string ModVersion = "[^"]+";', f'public const string ModVersion = "{semver}";', me_txt)
    if me_new != me_txt:
        with open(mod_entry_path, "w", encoding="utf-8") as f:
            f.write(me_new)

    subprocess.run(
        [
            DOTNET_BIN, "build", mod_proj,
            "-c", "Release",
            f"-p:RefsDir={refs_dir}",
            f"-o", mod_out,
            "--nologo",
        ],
        check=True,
    )
    dll_path = os.path.join(mod_out, "AscensionClimbQoL.dll")
    assert os.path.isfile(dll_path), f"Missing built {dll_path}"

    manifest = json.loads(open(os.path.join(DIR, "src", "mod", "AscensionClimbQoL.json"), "r", encoding="utf-8").read())
    manifest["version"] = semver
    manifest_bytes = (json.dumps(manifest, indent=2) + "\n").encode("utf-8")
    print(f"  Built {dll_path} ({os.path.getsize(dll_path):,} bytes, manifest version={semver})")
    return dll_path, manifest_bytes


def build_bootstrap_dex(tmp_dir: str, version: str) -> str:
    print("Building classes21.dex (BundledModBootstrap)...")
    src_orig = open(
        os.path.join(DIR, "src", "bootstrap", "com", "godot", "game", "BundledModBootstrap.java"),
        "r",
        encoding="utf-8",
    ).read()
    src_patched = re.sub(
        r'public static final String BUNDLE_VERSION = "[^"]+";',
        f'public static final String BUNDLE_VERSION = "{version}";',
        src_orig,
    )
    bs_src_dir = os.path.join(tmp_dir, "bs_src", "com", "godot", "game")
    bs_cls_dir = os.path.join(tmp_dir, "bs_cls")
    bs_dex_dir = os.path.join(tmp_dir, "bs_dex")
    os.makedirs(bs_src_dir, exist_ok=True)
    os.makedirs(bs_cls_dir, exist_ok=True)
    os.makedirs(bs_dex_dir, exist_ok=True)

    bs_java = os.path.join(bs_src_dir, "BundledModBootstrap.java")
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
    print(f"  Built classes21.dex ({os.path.getsize(dex_path):,} bytes)")
    return dex_path


def patch_sts2_application_dex(tmp_dir: str, src_apk: str) -> str:
    print("Patching Sts2Application.onCreate() in classes11.dex via apktool smali...")
    mini_apk = os.path.join(tmp_dir, "mini_dex11.apk")
    dec_dir = os.path.join(tmp_dir, "apktool_dec")
    rebuilt_mini = os.path.join(tmp_dir, "mini_rebuilt.apk")
    out_dex = os.path.join(tmp_dir, "patched_classes11.dex")

    with zipfile.ZipFile(src_apk, "r") as zin, zipfile.ZipFile(mini_apk, "w") as zout:
        orig_dex_bytes = zin.read("classes11.dex")
        zout.writestr("AndroidManifest.xml", zin.read("AndroidManifest.xml"))
        # apktool decodes classes.dex by default, so place classes11.dex as classes.dex in mini_apk
        zout.writestr("classes.dex", orig_dex_bytes)

    java_bin = os.path.join(JAVA_HOME, "bin/java")
    subprocess.run(
        [java_bin, "-jar", APKTOOL_JAR, "d", "-f", "-r", "--no-assets", "-o", dec_dir, mini_apk],
        check=True,
        env=_java_env(),
    )

    app_smali = os.path.join(dec_dir, "smali", "com", "godot", "game", "Sts2Application.smali")
    assert os.path.isfile(app_smali), f"Missing {app_smali}"
    txt = open(app_smali, "r", encoding="utf-8").read()

    pat = re.compile(
        r"(invoke-static\s+\{([vp]\d+)\},\s+Lcom/godot/game/Sts2LogcatCollector;->start\(Landroid/content/Context;\)V)"
    )
    m = pat.search(txt)
    assert m is not None, "Could not locate Sts2LogcatCollector.start(Context) in Sts2Application.smali!"
    ctx_reg = m.group(2)
    hook_call = (
        f"invoke-static {{{ctx_reg}}}, "
        f"Lcom/godot/game/BundledModBootstrap;->installIfNeeded(Landroid/content/Context;)V"
    )
    assert "BundledModBootstrap" not in txt, "Sts2Application.smali already patched!"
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
    print(f"  Patched classes11.dex ({len(orig_dex_bytes):,} -> {len(patched_bytes):,} bytes, hook reg={ctx_reg})")
    return out_dex


def is_sig_file(name: str) -> bool:
    if not name.startswith("META-INF/"):
        return False
    base = name[len("META-INF/"):]
    if "/" in base:
        return False
    return base == "MANIFEST.MF" or base.endswith((".SF", ".RSA", ".DSA", ".EC"))


def main():
    assert os.path.isfile(SHELL_APK), f"Missing {SHELL_APK}"
    assert os.path.isfile(PAYLOAD_SRC_APK), f"Missing {PAYLOAD_SRC_APK}"
    assert os.path.isfile(APKTOOL_JAR), f"Missing {APKTOOL_JAR}"

    version = open(os.path.join(DIR, "VERSION"), "r", encoding="utf-8").read().strip()
    os.makedirs(OUT_DIR, exist_ok=True)
    signed_apk = os.path.join(OUT_DIR, f"SlayTheSpire2_v0.111.0_split{version}.apk")
    buf_size = 4 * 1024 * 1024

    with tempfile.TemporaryDirectory(prefix="sts2_split_build_") as tmp_dir:
        dll_path, manifest_bytes = build_harmony_mod_dll(tmp_dir, version)
        classes21_dex = build_bootstrap_dex(tmp_dir, version)
        patched_classes11_dex = patch_sts2_application_dex(tmp_dir, SHELL_APK)

        raw_apk = os.path.join(tmp_dir, "raw.apk")
        aligned_apk = os.path.join(tmp_dir, "aligned.apk")

        print("Repacking Sts2MobileLauncher v0.1.15 with untouched vanilla payload + bundled AscensionClimbQoL mod...")
        with zipfile.ZipFile(SHELL_APK, "r") as zin, zipfile.ZipFile(PAYLOAD_SRC_APK, "r") as zpay_src, zipfile.ZipFile(raw_apk, "w") as zout:
            for item in zin.infolist():
                if is_sig_file(item.filename):
                    continue
                if item.filename in ("classes11.dex", "classes21.dex", PAYLOAD_ASSET, MOD_ASSET_JSON, MOD_ASSET_DLL):
                    continue
                zi = zipfile.ZipInfo(item.filename, date_time=item.date_time)
                zi.compress_type = item.compress_type
                zi.external_attr = item.external_attr
                with zin.open(item, "r") as sf, zout.open(zi, "w") as df:
                    shutil.copyfileobj(sf, df, buf_size)

            # Write patched classes11.dex and new classes21.dex
            for dex_name, dex_path in (("classes11.dex", patched_classes11_dex), ("classes21.dex", classes21_dex)):
                zi = zipfile.ZipInfo(dex_name, date_time=(2026, 12, 22, 0, 0, 0))
                zi.compress_type = zipfile.ZIP_DEFLATED
                with open(dex_path, "rb") as sf, zout.open(zi, "w") as df:
                    shutil.copyfileobj(sf, df, buf_size)

            # Copy 100% untouched vanilla SlayTheSpire2.zip uncompressed (ZIP_STORED) for fast PayloadManager import
            zi_pay = zipfile.ZipInfo(PAYLOAD_ASSET, date_time=(2026, 12, 22, 0, 0, 0))
            zi_pay.compress_type = zipfile.ZIP_STORED
            with zpay_src.open(PAYLOAD_ASSET, "r") as sf, zout.open(zi_pay, "w") as df:
                shutil.copyfileobj(sf, df, buf_size)

            # Embed standalone Harmony mod manifest + DLL
            zi_mj = zipfile.ZipInfo(MOD_ASSET_JSON, date_time=(2026, 12, 22, 0, 0, 0))
            zi_mj.compress_type = zipfile.ZIP_STORED
            zout.writestr(zi_mj, manifest_bytes)

            zi_md = zipfile.ZipInfo(MOD_ASSET_DLL, date_time=(2026, 12, 22, 0, 0, 0))
            zi_md.compress_type = zipfile.ZIP_STORED
            with open(dll_path, "rb") as sf, zout.open(zi_md, "w") as df:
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
        exp_dll_sha = hashlib.sha256(open(dll_path, "rb").read()).hexdigest()
        with zipfile.ZipFile(signed_apk, "r") as zout:
            assert zout.getinfo(PAYLOAD_ASSET).compress_type == zipfile.ZIP_STORED
            assert zout.getinfo(MOD_ASSET_JSON).compress_type == zipfile.ZIP_STORED
            assert zout.getinfo(MOD_ASSET_DLL).compress_type == zipfile.ZIP_STORED
            assert b"BundledModBootstrap" in zout.read("classes11.dex")
            assert b"BundledModBootstrap" in zout.read("classes21.dex")
            rb_dll_sha = hashlib.sha256(zout.read(MOD_ASSET_DLL)).hexdigest()
            assert rb_dll_sha == exp_dll_sha
        print(f"Verified read-back AscensionClimbQoL.dll SHA-256: {rb_dll_sha}")
        print(f"Done! Wrote: {signed_apk} ({os.path.getsize(signed_apk):,} bytes)")


if __name__ == "__main__":
    main()
