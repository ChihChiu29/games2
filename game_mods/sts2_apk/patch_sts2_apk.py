#!/usr/bin/env python3
"""Patch Slay the Spire 2 Android APK (v0.111.0) via Mono.Cecil IL patching:
  - Gold multiplier (default 5x)
  - Starting potion slots (default 5; vanilla 3)
  - Cards drawn per turn (default 6; vanilla 5)
  - Unlimited flat-price Card Removal at Shop (stays available until 0 removable cards remain)
  - 3 uses per Rest Site — any mix of Rest (HEAL) and Smith (SMITH)

Patches assets/payload/SlayTheSpire2.zip -> data_sts2_windows_x86_64/sts2.dll using
tools/Sts2Patcher (Mono.Cecil 0.11.6), repacks the APK, aligns with official
`zipalign -p -f 4`, and signs with official `apksigner` (v1 + v2 + v3).

Usage:
    python3 patch_sts2_apk.py [--mult 5] [--potions 5] [--draw 6] [--campfire-uses 3]
"""
import argparse
import hashlib
import os
import shutil
import subprocess
import tempfile
import zipfile

DIR = os.path.dirname(os.path.abspath(__file__))
SRC_APK = os.path.join(DIR, "STS2-v0.111.0-full-apkvision.apk")
OUT_DIR = os.path.join(DIR, "release")
PATCHER_PROJ = os.path.join(DIR, "tools", "Sts2Patcher", "Sts2Patcher.csproj")
KEY_DIR = "/home/chih/Workspace/git/games2/game_mods/common"

BUILD_TOOLS = "/home/chih/Android/Sdk/build-tools/36.1.0"
JAVA_HOME = "/home/chih/Tools/android-studio/jbr"
DOTNET_ROOT = os.path.expanduser("~/.dotnet")

PAYLOAD_ZIP_NAME = "assets/payload/SlayTheSpire2.zip"
STS2_DLL_NAME = "data_sts2_windows_x86_64/sts2.dll"
BCL_PREFIX = "assets/dotnet_bcl/"


def _java_env():
    env = os.environ.copy()
    env["JAVA_HOME"] = JAVA_HOME
    env["PATH"] = f"{JAVA_HOME}/bin:{env.get('PATH', '')}"
    return env


def _dotnet_env():
    env = os.environ.copy()
    env["DOTNET_ROOT"] = DOTNET_ROOT
    env["PATH"] = f"{DOTNET_ROOT}:{DOTNET_ROOT}/tools:{env.get('PATH', '')}"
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


def build_patcher(tmp_dir: str) -> str:
    out_dir = os.path.join(tmp_dir, "patcher_out")
    obj_dir = os.path.join(tmp_dir, "patcher_obj") + os.sep
    print("Building Sts2Patcher (Mono.Cecil)...")
    subprocess.run(
        [
            "dotnet", "build", PATCHER_PROJ,
            "-c", "Release",
            "-o", out_dir,
            f"-p:BaseIntermediateOutputPath={obj_dir}",
            "--nologo", "-v", "q",
        ],
        check=True,
        env=_dotnet_env(),
    )
    return os.path.join(out_dir, "Sts2Patcher.dll")


def is_sig_file(name: str) -> bool:
    if not name.startswith("META-INF/"):
        return False
    base = name[len("META-INF/"):]
    if "/" in base:
        return False
    return base == "MANIFEST.MF" or base.endswith((".SF", ".RSA", ".DSA", ".EC"))


def repack_apk_raw(src_apk: str, out_apk: str, override_paths: dict):
    """Stream-repack APK without loading large entries (e.g. 972 MB payload) into RAM."""
    buf_size = 4 * 1024 * 1024
    with zipfile.ZipFile(src_apk, "r") as zin, zipfile.ZipFile(out_apk, "w") as zout:
        for item in zin.infolist():
            if is_sig_file(item.filename):
                continue
            zi = zipfile.ZipInfo(item.filename, date_time=item.date_time)
            zi.compress_type = item.compress_type
            zi.external_attr = item.external_attr
            override_path = override_paths.get(item.filename)
            if override_path is not None:
                with open(override_path, "rb") as src_f, zout.open(zi, "w") as dst_f:
                    shutil.copyfileobj(src_f, dst_f, buf_size)
            else:
                with zin.open(item, "r") as src_f, zout.open(zi, "w") as dst_f:
                    shutil.copyfileobj(src_f, dst_f, buf_size)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--mult", type=int, default=5)
    ap.add_argument("--potions", type=int, default=5)
    ap.add_argument("--draw", type=int, default=6)
    ap.add_argument("--campfire-uses", type=int, default=3)
    args = ap.parse_args()
    assert 1 <= args.mult <= 127 and 1 <= args.potions <= 127 and 1 <= args.draw <= 127 and 1 <= args.campfire_uses <= 127

    with open(os.path.join(DIR, "VERSION"), "r", encoding="utf-8") as f:
        version = f.read().strip()

    os.makedirs(OUT_DIR, exist_ok=True)
    signed_apk = os.path.join(OUT_DIR, f"SlayTheSpire2_v0.111.0_mod{version}.apk")
    buf_size = 4 * 1024 * 1024

    with tempfile.TemporaryDirectory(prefix="sts2_build_") as tmp_dir:
        patcher_dll = build_patcher(tmp_dir)
        refs_dir = os.path.join(tmp_dir, "refs")
        os.makedirs(refs_dir, exist_ok=True)

        print("Streaming BCL DLLs + payload zip from APK...")
        patched_payload_path = os.path.join(tmp_dir, "SlayTheSpire2_patched.zip")
        with zipfile.ZipFile(SRC_APK, "r") as apk_in:
            for item in apk_in.infolist():
                if item.filename.startswith(BCL_PREFIX) and item.filename.endswith(".dll"):
                    out_p = os.path.join(refs_dir, os.path.basename(item.filename))
                    with apk_in.open(item, "r") as src_f, open(out_p, "wb") as dst_f:
                        shutil.copyfileobj(src_f, dst_f, buf_size)

            with apk_in.open(PAYLOAD_ZIP_NAME, "r") as pf, open(patched_payload_path, "wb") as out_f:
                shutil.copyfileobj(pf, out_f, buf_size)

        with zipfile.ZipFile(patched_payload_path, "r") as pz_in:
            pck_info = pz_in.getinfo("SlayTheSpire2.pck")
            orig_pck_crc, orig_pck_size = pck_info.CRC, pck_info.file_size
            for item in pz_in.infolist():
                if item.filename.startswith("data_sts2_windows_x86_64/") and item.filename.endswith(".dll"):
                    out_p = os.path.join(refs_dir, os.path.basename(item.filename))
                    with pz_in.open(item, "r") as src_f, open(out_p, "wb") as dst_f:
                        shutil.copyfileobj(src_f, dst_f, buf_size)

        orig_sts2 = os.path.join(refs_dir, "sts2.dll")
        stage_dir = os.path.join(tmp_dir, "stage")
        patched_sts2 = os.path.join(stage_dir, STS2_DLL_NAME)
        os.makedirs(os.path.dirname(patched_sts2), exist_ok=True)

        print(
            f"Patching sts2.dll ({args.mult}x gold, {args.potions} potion slots, "
            f"{args.draw} cards/turn, unlimited flat shop removal, {args.campfire_uses}x rest/smith)..."
        )
        subprocess.run(
            [
                "dotnet", patcher_dll,
                orig_sts2, patched_sts2,
                str(args.mult), str(args.potions), str(args.draw), str(args.campfire_uses),
            ],
            check=True,
            env=_dotnet_env(),
        )
        with open(patched_sts2, "rb") as f:
            expected_sha256 = hashlib.sha256(f.read()).hexdigest()
        shutil.rmtree(refs_dir, ignore_errors=True)

        print("Updating sts2.dll inside SlayTheSpire2.zip in-place (no .pck recompression)...")
        subprocess.run(
            ["zip", "-q", patched_payload_path, STS2_DLL_NAME],
            cwd=stage_dir,
            check=True,
        )
        shutil.rmtree(stage_dir, ignore_errors=True)

        raw_apk = os.path.join(tmp_dir, "raw.apk")
        aligned_apk = os.path.join(tmp_dir, "aligned.apk")

        print("Streaming raw APK repack...")
        repack_apk_raw(SRC_APK, raw_apk, {PAYLOAD_ZIP_NAME: patched_payload_path})
        os.remove(patched_payload_path)

        print("Running official zipalign -p -f 4...")
        subprocess.run(
            [os.path.join(BUILD_TOOLS, "zipalign"), "-p", "-f", "4", raw_apk, aligned_apk],
            check=True,
        )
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

        print("Reading back sts2.dll and verifying SlayTheSpire2.pck integrity from final APK...")
        with zipfile.ZipFile(signed_apk, "r") as apk_out:
            with apk_out.open(PAYLOAD_ZIP_NAME, "r") as pf:
                with zipfile.ZipFile(pf, "r") as pz_out:
                    rb_pck = pz_out.getinfo("SlayTheSpire2.pck")
                    assert (rb_pck.CRC, rb_pck.file_size) == (orig_pck_crc, orig_pck_size), (
                        f"SlayTheSpire2.pck metadata changed: {(rb_pck.CRC, rb_pck.file_size)} != {(orig_pck_crc, orig_pck_size)}"
                    )
                    rb_bytes = pz_out.read(STS2_DLL_NAME)
        rb_sha256 = hashlib.sha256(rb_bytes).hexdigest()
        assert rb_sha256 == expected_sha256, f"Read-back SHA-256 mismatch: {rb_sha256} != {expected_sha256}"
        print(f"Verified read-back sts2.dll SHA-256: {rb_sha256} ({len(rb_bytes):,} bytes)")
        print(f"Verified SlayTheSpire2.pck unchanged: CRC={rb_pck.CRC:#010x}, size={rb_pck.file_size:,} bytes")
        print(f"Done! Wrote: {signed_apk} ({os.path.getsize(signed_apk):,} bytes)")


if __name__ == "__main__":
    main()
