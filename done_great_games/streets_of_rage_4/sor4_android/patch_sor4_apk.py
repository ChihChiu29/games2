#!/usr/bin/env python3
"""
Streets of Rage 4 (Android APK v1.4.17, .NET 9 / Mono arm64-v8a) Roguelike Mod Patcher.

Pipeline:
  1. Extracts `lib/arm64-v8a/libassemblies.arm64-v8a.blob.so` from the source APK.
  2. Parses its ELF64 `payload` section (`XABA` v2 store @ 0x4000) and extracts `SOR4.dll`
     plus reference DLLs (`System.Private.CoreLib.dll`, `MonoGame.Framework.dll`,
     `StandaloneTypeModel.Android.Retail.dll`) into `work/assemblies/`.
  3. Builds `tools/Sor4ModLib` (.NET 9 C# runtime hooks) and `tools/Sor4Patcher` (Mono.Cecil IL patcher),
     clones `Sor4RoguelikeMod` into `SOR4.dll`, and applies all 11 gameplay/unlock/QoL hooks.
  4. Runs `ilverify` on all patched classes in `SOR4.patched.dll`.
  5. Re-packs `SOR4.patched.dll` as an `XALZ` block appended to the ELF `payload` section,
     updates the `XABA` descriptor for `SOR4.dll` (`idx=23`), ELF `sh_size`, and `e_shoff`.
  6. Repacks the APK (preserving uncompressed `.so` storage, stripping old `META-INF/` sigs),
     aligns with `zipalign -P 16 -f 4`, signs with `apksigner` (v1+v2+v3), and verifies
     `zipalign -c -P 16 4`, `apksigner verify --verbose`, ELF integrity, and `SOR4.dll` readback.
"""

import os
import struct
import subprocess
import sys
import zipfile
import lz4.block

DIR = os.path.dirname(os.path.abspath(__file__))
SRC_APK = os.path.join(DIR, "original", "crunchyroll-sor4-v1.4.17-mod-menu-apkvision.apk")
WORK_DIR = os.path.join(DIR, "work")
ASM_DIR = os.path.join(WORK_DIR, "assemblies")
OUT_DIR = os.path.join(DIR, "release")

BLOB_APK_PATH = "lib/arm64-v8a/libassemblies.arm64-v8a.blob.so"
KEYSTORE = "/home/chih/Workspace/git/games2/game_mods/common/gamemods.keystore"
BUILD_TOOLS = "/home/chih/Android/Sdk/build-tools/36.1.0"
JAVA_HOME = "/home/chih/Tools/android-studio/jbr"
DOTNET_ROOT = os.path.expanduser("~/.dotnet")

SOR4_XABA_DESC_OFF = 0x47C4   # descriptor entry for SOR4.dll in payload (relative to file start)
SOR4_XALZ_INDEX = 23          # XALZ descriptor index for SOR4.dll
PAYLOAD_SEC_IDX = 10          # ELF64 section index for `payload`
PAYLOAD_FILE_OFF = 0x4000     # File offset of `payload` section


def _dotnet_env() -> dict:
    env = os.environ.copy()
    env["DOTNET_ROOT"] = DOTNET_ROOT
    env["DOTNET_ROLL_FORWARD"] = "Major"
    env["PATH"] = f"{DOTNET_ROOT}:{DOTNET_ROOT}/tools:{env.get('PATH', '')}"
    return env


def _java_env() -> dict:
    env = os.environ.copy()
    env["JAVA_HOME"] = JAVA_HOME
    env["PATH"] = f"{JAVA_HOME}/bin:{env.get('PATH', '')}"
    return env


def decompress_xalz(chunk: bytes) -> tuple[int, bytes]:
    magic, idx, uncomp_len = struct.unpack_from("<4sII", chunk, 0)
    if magic != b"XALZ":
        raise ValueError(f"Expected XALZ magic, got {magic!r}")
    raw = lz4.block.decompress(chunk[12:], uncompressed_size=uncomp_len)
    if len(raw) != uncomp_len:
        raise ValueError(f"XALZ decompressed size mismatch: {len(raw)} != {uncomp_len}")
    return idx, raw


def compress_xalz(idx: int, raw: bytes) -> bytes:
    comp = lz4.block.compress(raw, store_size=False)
    return struct.pack("<4sII", b"XALZ", idx, len(raw)) + comp


def extract_blob_and_assemblies(apk_path: str) -> bytes:
    os.makedirs(ASM_DIR, exist_ok=True)
    with zipfile.ZipFile(apk_path, "r") as z:
        blob = z.read(BLOB_APK_PATH)

    blob_orig = os.path.join(WORK_DIR, "libassemblies.arm64-v8a.blob.so")
    with open(blob_orig, "wb") as f:
        f.write(blob)

    # Sanity-check XABA v2 header at PAYLOAD_FILE_OFF
    magic, ver, local_cnt, global_cnt, store_id = struct.unpack_from("<4sIIII", blob, PAYLOAD_FILE_OFF)
    assert magic == b"XABA", f"Bad XABA magic: {magic!r}"
    assert ver == 0x80010002, f"Unexpected XABA version: {ver:#x}"

    # Verify SOR4.dll descriptor at SOR4_XABA_DESC_OFF
    data_off, data_sz = struct.unpack_from("<II", blob, SOR4_XABA_DESC_OFF)
    xalz = blob[PAYLOAD_FILE_OFF + data_off : PAYLOAD_FILE_OFF + data_off + data_sz]
    idx, sor4_raw = decompress_xalz(xalz)
    assert idx == SOR4_XALZ_INDEX, f"Unexpected SOR4 XALZ index: {idx}"
    assert sor4_raw[:2] == b"MZ", "Decompressed SOR4.dll missing MZ header"

    sor4_path = os.path.join(ASM_DIR, "SOR4.dll")
    with open(sor4_path, "wb") as f:
        f.write(sor4_raw)
    print(f"[1] Extracted SOR4.dll ({len(sor4_raw):,} bytes, XALZ idx={idx}, rel={data_off:#x}, csz={data_sz:,})")
    return blob


def build_and_patch_sor4_dll() -> bytes:
    env = _dotnet_env()
    modlib_proj = os.path.join(DIR, "tools", "Sor4ModLib", "Sor4ModLib.csproj")
    patcher_proj = os.path.join(DIR, "tools", "Sor4Patcher", "Sor4Patcher.csproj")

    print("[2] Building Sor4ModLib and Sor4Patcher...")
    subprocess.run(["dotnet", "build", modlib_proj, "-c", "Release", "-v", "q"], check=True, env=env)
    subprocess.run(["dotnet", "build", patcher_proj, "-c", "Release", "-v", "q"], check=True, env=env)

    in_dll = os.path.join(ASM_DIR, "SOR4.dll")
    mod_dll = os.path.join(DIR, "tools", "Sor4ModLib", "bin", "Release", "net9.0", "Sor4ModLib.dll")
    out_dll = os.path.join(WORK_DIR, "SOR4.patched.dll")
    patcher_dll = os.path.join(DIR, "tools", "Sor4Patcher", "bin", "Release", "net8.0", "Sor4Patcher.dll")

    print("[3] Patching SOR4.dll with Mono.Cecil...")
    subprocess.run(["dotnet", patcher_dll, in_dll, mod_dll, out_dll], check=True, env=env)

    print("[4] Running ilverify on all patched types...")
    subprocess.run(
        [
            "ilverify",
            out_dll,
            "-s", "System.Private.CoreLib",
            "-r", os.path.join(ASM_DIR, "*.dll"),
            "-i",
            "Sor4RoguelikeMod|GameState|LevelState|ActivableInstance|DestroyableObjectInstance|"
            "PhysicalObjectBase|Character|ChallengeOrCampaign|CharacterSelectionScreen|SaveGame|"
            "CampaignAllStagesFinished|StoryStageFinished|PlayableCharacter|launch_cutscene|MetaGameGlobalState",
        ],
        check=True,
        env=env,
    )

    with open(out_dll, "rb") as f:
        return f.read()


def repack_blob_elf(orig_blob: bytes, patched_sor4_dll: bytes) -> bytes:
    # Verify ELF64 header
    assert orig_blob[:4] == b"\x7fELF" and orig_blob[4] == 2 and orig_blob[5] == 1
    e_shoff = struct.unpack_from("<Q", orig_blob, 40)[0]
    e_shentsize, e_shnum = struct.unpack_from("<HH", orig_blob, 58)
    assert e_shentsize == 64 and e_shnum == 11, f"Unexpected ELF shdr layout: {e_shentsize}x{e_shnum}"

    # Verify section 10 (`payload`) sits at PAYLOAD_FILE_OFF .. e_shoff
    sh10_off = e_shoff + PAYLOAD_SEC_IDX * e_shentsize
    sh10_offset, sh10_size = struct.unpack_from("<QQ", orig_blob, sh10_off + 24)
    assert sh10_offset == PAYLOAD_FILE_OFF, f"Unexpected payload sh_offset: {sh10_offset:#x}"
    assert sh10_offset + sh10_size == e_shoff, f"payload end {sh10_offset + sh10_size:#x} != e_shoff {e_shoff:#x}"

    # Compress patched SOR4.dll as XALZ (align append offset to 8 bytes)
    new_xalz = compress_xalz(SOR4_XALZ_INDEX, patched_sor4_dll)
    pad_len = (-sh10_size) & 7
    new_data_off = sh10_size + pad_len
    new_data_sz = len(new_xalz)

    # Build new ELF:
    #   [0 .. e_shoff] + pad + new_xalz + [aligned section headers]
    head = bytearray(orig_blob[:e_shoff])
    shdrs = bytearray(orig_blob[e_shoff : e_shoff + e_shnum * e_shentsize])
    assert len(orig_blob) == e_shoff + e_shnum * e_shentsize, "Unexpected trailing bytes after shdrs"

    # Update XABA descriptor for SOR4.dll
    struct.pack_into("<II", head, SOR4_XABA_DESC_OFF, new_data_off, new_data_sz)

    new_payload_size = new_data_off + new_data_sz
    end_pad = (-new_payload_size) & 7
    new_e_shoff = PAYLOAD_FILE_OFF + new_payload_size + end_pad

    # Update ELF header e_shoff and Section 10 sh_size
    struct.pack_into("<Q", head, 40, new_e_shoff)
    struct.pack_into("<Q", shdrs, PAYLOAD_SEC_IDX * e_shentsize + 32, new_payload_size)

    new_blob = bytes(head) + (b"\x00" * pad_len) + new_xalz + (b"\x00" * end_pad) + bytes(shdrs)

    # Self-check round-trip decompression
    chk_off, chk_sz = struct.unpack_from("<II", new_blob, SOR4_XABA_DESC_OFF)
    chk_idx, chk_raw = decompress_xalz(new_blob[PAYLOAD_FILE_OFF + chk_off : PAYLOAD_FILE_OFF + chk_off + chk_sz])
    assert chk_idx == SOR4_XALZ_INDEX and chk_raw == patched_sor4_dll
    print(f"[5] Repacked {BLOB_APK_PATH}: {len(orig_blob):,} -> {len(new_blob):,} bytes (SOR4 XALZ @ +{new_data_off:#x}, {new_data_sz:,} bytes)")
    return new_blob


def repack_apk_raw(src_apk: str, dst_apk: str, replacements: dict[str, bytes]) -> None:
    with zipfile.ZipFile(src_apk, "r") as zin, zipfile.ZipFile(dst_apk, "w") as zout:
        for item in zin.infolist():
            name = item.filename
            # Strip old META-INF signature files (apksigner regenerates them)
            if name.startswith("META-INF/") and (
                name.endswith(".SF") or name.endswith(".RSA") or name.endswith(".DSA")
                or name.endswith(".EC") or name == "META-INF/MANIFEST.MF"
            ):
                continue

            zi = zipfile.ZipInfo(name, date_time=item.date_time)
            zi.compress_type = item.compress_type
            zi.external_attr = item.external_attr
            zi.flag_bits = item.flag_bits & ~0x08

            if name in replacements:
                # Ensure .so files stay ZIP_STORED for direct mmap / 16KB page alignment
                if name.endswith(".so"):
                    zi.compress_type = zipfile.ZIP_STORED
                zout.writestr(zi, replacements[name], compress_type=zi.compress_type)
            else:
                data = zin.read(name)
                zout.writestr(zi, data, compress_type=zi.compress_type)


def verify_apk(apk_path: str, expected_sor4_dll: bytes) -> None:
    print("\n[VERIFY] Checking zipalign -c -P 16 4...")
    subprocess.run([os.path.join(BUILD_TOOLS, "zipalign"), "-c", "-P", "16", "4", apk_path], check=True)

    print("[VERIFY] Checking zipalign -c 4...")
    subprocess.run([os.path.join(BUILD_TOOLS, "zipalign"), "-c", "4", apk_path], check=True)

    print("[VERIFY] Checking apksigner verify --verbose...")
    subprocess.run(
        [os.path.join(BUILD_TOOLS, "apksigner"), "verify", "--verbose", apk_path],
        check=True,
        env=_java_env(),
    )

    print("[VERIFY] Reading back libassemblies.arm64-v8a.blob.so & SOR4.dll from final APK...")
    with zipfile.ZipFile(apk_path, "r") as z:
        info = z.getinfo(BLOB_APK_PATH)
        assert info.compress_type == zipfile.ZIP_STORED, f"{BLOB_APK_PATH} must be ZIP_STORED!"
        blob = z.read(BLOB_APK_PATH)

    chk_off, chk_sz = struct.unpack_from("<II", blob, SOR4_XABA_DESC_OFF)
    chk_idx, chk_raw = decompress_xalz(blob[PAYLOAD_FILE_OFF + chk_off : PAYLOAD_FILE_OFF + chk_off + chk_sz])
    assert chk_idx == SOR4_XALZ_INDEX
    assert chk_raw == expected_sor4_dll, "Readback SOR4.dll does not match patched DLL!"

    # Also run readelf -S on extracted blob to confirm valid ELF
    tmp_blob = os.path.join(WORK_DIR, "readback_blob.so")
    with open(tmp_blob, "wb") as f:
        f.write(blob)
    subprocess.run(["readelf", "-h", "-S", tmp_blob], check=True, stdout=subprocess.DEVNULL)
    os.remove(tmp_blob)
    print(f"[VERIFY] ALL CHECKS PASSED! Final APK: {apk_path} ({os.path.getsize(apk_path):,} bytes)")


def main() -> int:
    version = open(os.path.join(DIR, "VERSION"), "r", encoding="utf-8").read().strip()
    os.makedirs(OUT_DIR, exist_ok=True)
    os.makedirs(WORK_DIR, exist_ok=True)

    if not os.path.exists(SRC_APK):
        print(f"ERROR: Source APK not found: {SRC_APK}", file=sys.stderr)
        return 1

    orig_blob = extract_blob_and_assemblies(SRC_APK)
    patched_sor4 = build_and_patch_sor4_dll()
    new_blob = repack_blob_elf(orig_blob, patched_sor4)

    raw_apk = os.path.join(WORK_DIR, f".tmp_sor4_mod{version}_raw.apk")
    aligned_apk = os.path.join(WORK_DIR, f".tmp_sor4_mod{version}_aligned.apk")
    signed_apk = os.path.join(OUT_DIR, f"SoR4_{version}.apk")

    print("[6] Repacking APK (1.6 GB, preserving stored assets)...")
    repack_apk_raw(SRC_APK, raw_apk, {BLOB_APK_PATH: new_blob})

    print("[7] Running zipalign -P 16 -f 4...")
    subprocess.run([os.path.join(BUILD_TOOLS, "zipalign"), "-P", "16", "-f", "4", raw_apk, aligned_apk], check=True)
    os.remove(raw_apk)

    print("[8] Signing with official apksigner (v1 + v2 + v3)...")
    subprocess.run(
        [
            os.path.join(BUILD_TOOLS, "apksigner"),
            "sign",
            "--ks", KEYSTORE,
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

    verify_apk(signed_apk, patched_sor4)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
