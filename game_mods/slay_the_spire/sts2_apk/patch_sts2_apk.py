#!/usr/bin/env python3
"""Patch Slay the Spire 2 Android APK (v0.111.0) on official Sts2MobileLauncher v0.1.15:
  - Clean official shell app (Sts2MobileLauncher v0.1.15 + sts2-android-compat v0.8.1, no ApkVision wrapper)
  - Ascension Climb mode ("Ascension 0 to 10, nonstop.") via Sts2ClimbMod.dll:
      * 4th Play button, A0 start, Diverse (All Cards) + Colorless Cards checkboxes (default ON)
      * Act 3 -> Act 1 loop incrementing Ascension +1 (A0 -> A10), Victory after A10, Save & Continue
  - All 5 characters & Daily/Custom Play modes unlocked from the start (cards/relics/epochs untouched)
  - Gold multiplier (default 5x)
  - Starting potion slots (default 5; vanilla 3)
  - Cards drawn per turn (default 6; vanilla 5)
  - Unlimited flat-price Card Removal at Shop (stays available until 0 removable cards remain)
  - 3 uses per Rest Site — any mix of Rest (HEAL) and Smith (SMITH)

Usage:
    python3 patch_sts2_apk.py [--mult 5] [--potions 5] [--draw 6] [--campfire-uses 3]
"""
import argparse
import hashlib
import json
import os
import shutil
import subprocess
import tempfile
import zipfile

DIR = os.path.dirname(os.path.abspath(__file__))
SHELL_APK = os.path.join(DIR, "sts2-re-v0.1.15-importer.apk")
PAYLOAD_SRC_APK = os.path.join(DIR, "STS2-v0.111.0-full-apkvision.apk")
OUT_DIR = os.path.join(DIR, "release")
PATCHER_PROJ = os.path.join(DIR, "tools", "Sts2Patcher", "Sts2Patcher.csproj")
CLIMB_PROJ = os.path.join(DIR, "tools", "Sts2ClimbMod", "Sts2ClimbMod.csproj")
KEY_DIR = "/home/chih/Workspace/git/games2/game_mods/common"

BUILD_TOOLS = "/home/chih/Android/Sdk/build-tools/36.1.0"
JAVA_HOME = "/home/chih/Tools/android-studio/jbr"
DOTNET_ROOT = os.path.expanduser("~/.dotnet")

PAYLOAD_ZIP_NAME = "assets/payload/SlayTheSpire2.zip"
STS2_DIR = "data_sts2_windows_x86_64"
STS2_DLL_NAME = f"{STS2_DIR}/sts2.dll"
CLIMB_DLL_NAME = f"{STS2_DIR}/Sts2ClimbMod.dll"
STS2_DEPS_NAME = f"{STS2_DIR}/sts2.deps.json"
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


def build_climb_mod(tmp_dir: str, refs_dir: str) -> str:
    out_dir = os.path.join(tmp_dir, "climb_out")
    obj_dir = os.path.join(tmp_dir, "climb_obj") + os.sep
    print("Building Sts2ClimbMod.dll (.NET 9.0)...")
    subprocess.run(
        [
            "dotnet", "build", CLIMB_PROJ,
            "-c", "Release",
            "-o", out_dir,
            f"-p:Sts2RefsDir={refs_dir}",
            f"-p:BaseIntermediateOutputPath={obj_dir}",
            "--nologo", "-v", "q",
        ],
        check=True,
        env=_dotnet_env(),
    )
    return os.path.join(out_dir, "Sts2ClimbMod.dll")


def patch_deps_json(orig_deps_bytes: bytes) -> bytes:
    deps = json.loads(orig_deps_bytes.decode("utf-8"))
    for tgt_name, tgt_map in deps.get("targets", {}).items():
        if not tgt_map:
            continue
        if "sts2/0.1.0" in tgt_map:
            tgt_map["sts2/0.1.0"].setdefault("dependencies", {})["Sts2ClimbMod"] = "1.0.0"
        tgt_map["Sts2ClimbMod/1.0.0"] = {
            "runtime": {
                "Sts2ClimbMod.dll": {}
            }
        }
    deps.setdefault("libraries", {})["Sts2ClimbMod/1.0.0"] = {
        "type": "project",
        "serviceable": False,
        "sha512": ""
    }
    return (json.dumps(deps, indent=2) + "\n").encode("utf-8")


def is_sig_file(name: str) -> bool:
    if not name.startswith("META-INF/"):
        return False
    base = name[len("META-INF/"):]
    if "/" in base:
        return False
    return base == "MANIFEST.MF" or base.endswith((".SF", ".RSA", ".DSA", ".EC"))


def repack_shell_with_payload(shell_apk: str, out_apk: str, payload_zip_path: str):
    """Stream-copy official Sts2MobileLauncher APK and embed assets/payload/SlayTheSpire2.zip (STORED)."""
    buf_size = 4 * 1024 * 1024
    wrote_payload = False
    with zipfile.ZipFile(shell_apk, "r") as zin, zipfile.ZipFile(out_apk, "w") as zout:
        for item in zin.infolist():
            if is_sig_file(item.filename):
                continue
            if item.filename == PAYLOAD_ZIP_NAME:
                continue
            zi = zipfile.ZipInfo(item.filename, date_time=item.date_time)
            zi.compress_type = item.compress_type
            zi.external_attr = item.external_attr
            with zin.open(item, "r") as src_f, zout.open(zi, "w") as dst_f:
                shutil.copyfileobj(src_f, dst_f, buf_size)
        # Embed bundled payload zip uncompressed (ZIP_STORED) for fast AssetManager streaming
        zi_p = zipfile.ZipInfo(PAYLOAD_ZIP_NAME, date_time=(2026, 12, 20, 0, 0, 0))
        zi_p.compress_type = zipfile.ZIP_STORED
        with open(payload_zip_path, "rb") as src_f, zout.open(zi_p, "w") as dst_f:
            shutil.copyfileobj(src_f, dst_f, buf_size)
        wrote_payload = True
    assert wrote_payload


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--mult", type=int, default=5)
    ap.add_argument("--potions", type=int, default=5)
    ap.add_argument("--draw", type=int, default=6)
    ap.add_argument("--campfire-uses", type=int, default=3)
    args = ap.parse_args()
    assert 1 <= args.mult <= 127 and 1 <= args.potions <= 127 and 1 <= args.draw <= 127 and 1 <= args.campfire_uses <= 127

    assert os.path.exists(SHELL_APK), f"Missing official shell APK: {SHELL_APK}"
    assert os.path.exists(PAYLOAD_SRC_APK), f"Missing source payload APK: {PAYLOAD_SRC_APK}"

    with open(os.path.join(DIR, "VERSION"), "r", encoding="utf-8") as f:
        version = f.read().strip()

    os.makedirs(OUT_DIR, exist_ok=True)
    signed_apk = os.path.join(OUT_DIR, f"SlayTheSpire2_v0.111.0_mod{version}.apk")
    buf_size = 4 * 1024 * 1024

    with tempfile.TemporaryDirectory(prefix="sts2_build_") as tmp_dir:
        patcher_dll = build_patcher(tmp_dir)
        refs_dir = os.path.join(tmp_dir, "refs")
        os.makedirs(refs_dir, exist_ok=True)

        print("Streaming BCL DLLs from official shell v0.1.15 & payload zip from source APK...")
        patched_payload_path = os.path.join(tmp_dir, "SlayTheSpire2_patched.zip")
        with zipfile.ZipFile(SHELL_APK, "r") as shell_in:
            for item in shell_in.infolist():
                if item.filename.startswith(BCL_PREFIX) and item.filename.endswith(".dll"):
                    out_p = os.path.join(refs_dir, os.path.basename(item.filename))
                    with shell_in.open(item, "r") as src_f, open(out_p, "wb") as dst_f:
                        shutil.copyfileobj(src_f, dst_f, buf_size)

        with zipfile.ZipFile(PAYLOAD_SRC_APK, "r") as apk_in:
            with apk_in.open(PAYLOAD_ZIP_NAME, "r") as pf, open(patched_payload_path, "wb") as out_f:
                shutil.copyfileobj(pf, out_f, buf_size)

        with zipfile.ZipFile(patched_payload_path, "r") as pz_in:
            pck_info = pz_in.getinfo("SlayTheSpire2.pck")
            orig_pck_crc, orig_pck_size = pck_info.CRC, pck_info.file_size
            orig_deps_bytes = pz_in.read(STS2_DEPS_NAME)
            for item in pz_in.infolist():
                if item.filename.startswith(f"{STS2_DIR}/") and item.filename.endswith(".dll"):
                    out_p = os.path.join(refs_dir, os.path.basename(item.filename))
                    with pz_in.open(item, "r") as src_f, open(out_p, "wb") as dst_f:
                        shutil.copyfileobj(src_f, dst_f, buf_size)

        climb_dll = build_climb_mod(tmp_dir, refs_dir)
        orig_sts2 = os.path.join(refs_dir, "sts2.dll")
        stage_dir = os.path.join(tmp_dir, "stage")
        patched_sts2 = os.path.join(stage_dir, STS2_DLL_NAME)
        staged_climb = os.path.join(stage_dir, CLIMB_DLL_NAME)
        staged_deps = os.path.join(stage_dir, STS2_DEPS_NAME)
        os.makedirs(os.path.dirname(patched_sts2), exist_ok=True)
        shutil.copy2(climb_dll, staged_climb)

        with open(staged_deps, "wb") as df:
            df.write(patch_deps_json(orig_deps_bytes))

        print(
            f"Patching sts2.dll ({args.mult}x gold, {args.potions} potion slots, "
            f"{args.draw} cards/turn, unlimited flat shop removal, {args.campfire_uses}x rest/smith, "
            f"unlocks + Ascension Climb)..."
        )
        subprocess.run(
            [
                "dotnet", patcher_dll,
                orig_sts2, patched_sts2,
                str(args.mult), str(args.potions), str(args.draw), str(args.campfire_uses),
                staged_climb,
            ],
            check=True,
            env=_dotnet_env(),
        )
        with open(patched_sts2, "rb") as f:
            expected_sts2_sha = hashlib.sha256(f.read()).hexdigest()
        with open(staged_climb, "rb") as f:
            expected_climb_sha = hashlib.sha256(f.read()).hexdigest()
        shutil.rmtree(refs_dir, ignore_errors=True)

        print("Updating sts2.dll, Sts2ClimbMod.dll, and sts2.deps.json inside SlayTheSpire2.zip (no .pck recompression)...")
        subprocess.run(
            ["zip", "-q", patched_payload_path, STS2_DLL_NAME, CLIMB_DLL_NAME, STS2_DEPS_NAME],
            cwd=stage_dir,
            check=True,
        )
        shutil.rmtree(stage_dir, ignore_errors=True)

        raw_apk = os.path.join(tmp_dir, "raw.apk")
        aligned_apk = os.path.join(tmp_dir, "aligned.apk")

        print("Repacking official Sts2MobileLauncher v0.1.15 shell + patched payload zip...")
        repack_shell_with_payload(SHELL_APK, raw_apk, patched_payload_path)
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

        print("Reading back sts2.dll, Sts2ClimbMod.dll, sts2.deps.json, and SlayTheSpire2.pck from final APK...")
        with zipfile.ZipFile(signed_apk, "r") as apk_out:
            names = set(apk_out.namelist())
            assert "lib/arm64-v8a/libAPKVISION.so" not in names and "assets/AVConfig.json" not in names, "ApkVision files found!"
            with apk_out.open(PAYLOAD_ZIP_NAME, "r") as pf:
                with zipfile.ZipFile(pf, "r") as pz_out:
                    rb_pck = pz_out.getinfo("SlayTheSpire2.pck")
                    assert (rb_pck.CRC, rb_pck.file_size) == (orig_pck_crc, orig_pck_size)
                    rb_sts2 = pz_out.read(STS2_DLL_NAME)
                    rb_climb = pz_out.read(CLIMB_DLL_NAME)
                    rb_deps = json.loads(pz_out.read(STS2_DEPS_NAME).decode("utf-8"))
                    assert "Sts2ClimbMod/1.0.0" in rb_deps["libraries"]
        assert hashlib.sha256(rb_sts2).hexdigest() == expected_sts2_sha
        assert hashlib.sha256(rb_climb).hexdigest() == expected_climb_sha
        print(f"Verified read-back sts2.dll SHA-256      : {expected_sts2_sha} ({len(rb_sts2):,} bytes)")
        print(f"Verified read-back Sts2ClimbMod.dll SHA  : {expected_climb_sha} ({len(rb_climb):,} bytes)")
        print(f"Verified SlayTheSpire2.pck unchanged     : CRC={rb_pck.CRC:#010x}, size={rb_pck.file_size:,} bytes")
        print(f"Done! Wrote: {signed_apk} ({os.path.getsize(signed_apk):,} bytes)")


if __name__ == "__main__":
    main()
