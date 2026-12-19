#!/usr/bin/env python3
"""Patch Vampire Crawlers Android APK (v1.7.1, Unity IL2CPP v31 ARM64):
  1. Fix re-sign crash in classes.dex:
       com.pairip.SignatureCheck.verifyIntegrity @ 0x002B90A4:
       if-nez v0, +0x12 (3900 1200) -> goto +0x12; nop (2812 0000)
       (original ApkVision loader / libstub.so kept untouched)
  2. 5x Gold / Coins (PlayerModel::AddCoins @ 0x0636D47C; positive gains only,
       clamped to game's native 0x7FF89EC0 cap)
  3. XP Gain: 1x (vanilla default; configurable via --xp-mult)
  4. +2 Extra Card Draw per turn & +2 Max Hand Size:
       PlayerStats::GetStartingDealCount @ 0x06254B84 (add w0, w19, #extra_draw)
       PlayerModel::TryGetCurrentMaxHandSize @ 0x0636DAB8 (+extra_draw on valid hand cap)
  5. Disable / Skip Tutorials:
       ProgressionSaveLoadManager::get_IsTutorialComplete @ 0x061F1AF4 -> mov w0, #1
       ProgressionData::get_IsTutorialComplete @ 0x06586124 -> mov w0, #1
       ProgressionData::get_IsWildCardTutorialComplete @ 0x0658612C -> mov w0, #1
       DestructibleCard::OnDestructibleBumped @ 0x062C7B48 -> mov w8, #1

Uses streaming 4 MB I/O, aligns with official `zipalign -p -f 4`, signs with
official `apksigner`, and verifies alignment, signature, DEX validity, and read-back ARM64 bytes.

Usage:
    python3 patch_vc_apk.py [--coin-mult 5] [--xp-mult 1] [--extra-draw 2]
"""
import argparse
import hashlib
import os
import shutil
import struct
import subprocess
import tempfile
import zipfile
import zlib

DIR = os.path.dirname(os.path.abspath(__file__))
SRC_APK = os.path.join(DIR, "Vampire-Crawlers-v1.7.1-full-apkvision.apk")
OUT_DIR = os.path.join(DIR, "release")
KEY_DIR = "/home/chih/Workspace/git/games2/game_mods/common"

BUILD_TOOLS = "/home/chih/Android/Sdk/build-tools/36.1.0"
JAVA_HOME = "/home/chih/Tools/android-studio/jbr"

LIB_IL2CPP = "lib/arm64-v8a/libil2cpp.so"
CLASSES_DEX = "classes.dex"
BUF_SIZE = 4 * 1024 * 1024

INSN_RET = 0xD65F03C0

# Code cave inside PlayerModel::AddLevels_DEBUG (0x0636D290 -> ret; cave 0x0636D294..0x0636D30C = 120 bytes)
# Verified: 0 external B/BL instructions target 0x0636D294..0x0636D30C
CAVE_START = 0x0636D294
CAVE_END = 0x0636D30C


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


# --- ARM64 encoders ---
def asm_b(pc: int, target: int) -> int:
    diff = target - pc
    assert diff % 4 == 0 and -(1 << 27) <= diff < (1 << 27), f"B out of range: {pc:#x} -> {target:#x}"
    return 0x14000000 | ((diff >> 2) & 0x03FFFFFF)


def asm_b_cond(pc: int, target: int, cond: int) -> int:
    diff = target - pc
    assert diff % 4 == 0 and -(1 << 20) <= diff < (1 << 20)
    return 0x54000000 | (((diff >> 2) & 0x7FFFF) << 5) | (cond & 0xF)


def asm_movz_w(rd: int, imm16: int) -> int:
    assert 0 <= imm16 <= 0xFFFF
    return 0x52800000 | (imm16 << 5) | (rd & 0x1F)


def asm_add_w_imm(rd: int, rn: int, imm12: int) -> int:
    assert 0 <= imm12 <= 0xFFF
    return 0x11000000 | (imm12 << 10) | ((rn & 0x1F) << 5) | (rd & 0x1F)


def asm_cmp_w_imm(rn: int, imm12: int) -> int:
    assert 0 <= imm12 <= 0xFFF
    return 0x7100001F | (imm12 << 10) | ((rn & 0x1F) << 5)


def parse_elf64_segs(buf: bytearray):
    assert buf[:4] == b"\x7fELF" and buf[4] == 2
    e_phoff = struct.unpack_from("<Q", buf, 32)[0]
    e_phentsize, e_phnum = struct.unpack_from("<HH", buf, 54)
    segs = []
    for i in range(e_phnum):
        p_type, p_flags, p_off, p_va, _, p_filesz, p_memsz, _ = struct.unpack_from(
            "<IIQQQQQQ", buf, e_phoff + i * e_phentsize
        )
        if p_type == 1:
            segs.append((p_va, p_off, p_filesz, p_memsz, p_flags))
    return segs


def va_to_off(segs, va: int) -> int:
    for p_va, p_off, p_filesz, _, _ in segs:
        if p_va <= va < p_va + p_filesz:
            return p_off + (va - p_va)
    raise ValueError(f"VA {va:#x} not in any PT_LOAD segment")


def patch_classes_dex(src_path: str, dst_path: str) -> dict:
    """Bypass re-sign crash in com.pairip.SignatureCheck.verifyIntegrity(Context):
    0x002B90A4: 3900 1200 (if-nez v0, +0x12) -> 2812 0000 (goto +0x12; nop)
    so verifyIntegrity jumps straight to 'Signature check ok' and returns cleanly
    after re-signing with our keystore, without disturbing DEX string_ids order."""
    with open(src_path, "rb") as f:
        buf = bytearray(f.read())
    assert buf[:4] == b"dex\n", "Invalid DEX magic"
    off = 0x002B90A4
    expected = bytes.fromhex("39001200")  # if-nez v0, +0x12 (002c -> 003e)
    replacement = bytes.fromhex("28120000")  # goto +0x12; nop
    actual = bytes(buf[off:off + 4])
    assert actual == expected, f"classes.dex mismatch at {off:#x}: got {actual.hex()}, expected {expected.hex()}"
    buf[off:off + 4] = replacement

    # Recompute DEX SHA-1 signature (bytes 12..32 over bytes 32..end) and Adler32 checksum (bytes 8..12 over bytes 12..end)
    buf[12:32] = hashlib.sha1(buf[32:]).digest()
    struct.pack_into("<I", buf, 8, zlib.adler32(buf[12:]) & 0xFFFFFFFF)

    print(f"  [1] classes.dex @ {off:#010x}: SignatureCheck.verifyIntegrity -> goto +0x12 (re-sign fix; libstub.so untouched)")
    with open(dst_path, "wb") as f:
        f.write(buf)
    return {"sha256": hashlib.sha256(buf).hexdigest(), "size": len(buf)}


def patch_libil2cpp(src_path: str, dst_path: str, args) -> dict:
    with open(src_path, "rb") as f:
        buf = bytearray(f.read())
    segs = parse_elf64_segs(buf)

    def write_u32(va: int, word: int, expected: int = None):
        off = va_to_off(segs, va)
        if expected is not None:
            actual = struct.unpack_from("<I", buf, off)[0]
            assert actual == expected, f"Opcode mismatch at {va:#x}: got {actual:#010x}, expected {expected:#010x}"
        struct.pack_into("<I", buf, off, word)

    # Neutralize PlayerModel::AddLevels_DEBUG entry to host our code cave cleanly
    write_u32(0x0636D290, INSN_RET, expected=0xA9BE57FE)

    cave_pc = CAVE_START
    helpers = {}

    def emit(word: int):
        nonlocal cave_pc
        assert cave_pc + 4 <= CAVE_END, f"Code cave overflow at {cave_pc:#x} (limit {CAVE_END:#x})"
        write_u32(cave_pc, word)
        cave_pc += 4

    # 2. Coin Multiplier (PlayerModel::AddCoins @ 0x0636D47C; w20 = coin amount after Greed)
    if args.coin_mult > 1:
        h_coins = cave_pc
        helpers["helper_coin_mult"] = h_coins
        done_pc = h_coins + 8 * 4
        emit(asm_cmp_w_imm(20, 0))                # cmp w20, #0
        emit(asm_b_cond(cave_pc, done_pc, 13))    # b.le done
        emit(asm_movz_w(9, args.coin_mult))       # mov w9, #coin_mult
        emit(0x9B297E89)                          # smull x9, w20, w9
        emit(0x5293D80A)                          # mov w10, #0x9ec0
        emit(0x72AFFF0A)                          # movk w10, #0x7ff8, lsl #16 (0x7ff89ec0 game cap)
        emit(0xEB0A013F)                          # cmp x9, x10
        emit(0x1A89C154)                          # csel w20, w10, w9, gt
        assert cave_pc == done_pc
        emit(0xF9404260)                          # displaced ldr x0, [x19, #0x80]
        emit(asm_b(cave_pc, 0x0636D480))          # b 0x0636d480
        write_u32(0x0636D47C, asm_b(0x0636D47C, h_coins), expected=0xF9404260)
        print(f"  [2] PlayerModel::AddCoins: {args.coin_mult}x Gold/Coins (positive gains, clamped to 0x7FF89EC0)")

    # 3. XP Multiplier (PlayerModel::AddXp @ 0x0636AC64; w22 = XP amount)
    if args.xp_mult > 1:
        h_xp = cave_pc
        helpers["helper_xp_mult"] = h_xp
        done_pc = h_xp + 7 * 4
        emit(asm_cmp_w_imm(22, 0))                # cmp w22, #0
        emit(asm_b_cond(cave_pc, done_pc, 13))    # b.le done
        emit(asm_movz_w(9, args.xp_mult))         # mov w9, #xp_mult
        emit(0x9B297EC9)                          # smull x9, w22, w9
        emit(0xB2407BEA)                          # mov x10, #0x7fffffff
        emit(0xEB0A013F)                          # cmp x9, x10
        emit(0x1A89C156)                          # csel w22, w10, w9, gt
        assert cave_pc == done_pc
        emit(0xF940C668)                          # displaced ldr x8, [x19, #0x188]
        emit(asm_b(cave_pc, 0x0636AC68))          # b 0x0636ac68
        write_u32(0x0636AC64, asm_b(0x0636AC64, h_xp), expected=0xF940C668)
        print(f"  [3] PlayerModel::AddXp: {args.xp_mult}x XP (positive gains, int32-clamped)")

    # 4. Extra Card Draw per Turn & +Extra Max Hand Size
    if args.extra_draw > 0:
        write_u32(0x06254B84, asm_add_w_imm(0, 19, args.extra_draw), expected=0x2A1303E0)
        h_hand = cave_pc
        helpers["helper_max_hand"] = h_hand
        emit(asm_add_w_imm(22, 22, args.extra_draw))  # add w22, w22, #extra_draw
        emit(0xB9000276)                              # displaced str w22, [x19]
        emit(asm_b(cave_pc, 0x0636DABC))              # b 0x0636dabc
        write_u32(0x0636DAB8, asm_b(0x0636DAB8, h_hand), expected=0xB9000276)
        print(f"  [4] Card Draw & Hand Size: +{args.extra_draw} deal/turn & +{args.extra_draw} max hand size")

    # 5. Disable / Skip Tutorials (including inlined Wild Card tutorial check in DestructibleCard::OnDestructibleBumped)
    write_u32(0x061F1AF4, asm_movz_w(0, 1), expected=0x39418000)  # ProgressionSaveLoadManager::get_IsTutorialComplete -> true
    write_u32(0x06586124, asm_movz_w(0, 1), expected=0x39418000)  # ProgressionData::get_IsTutorialComplete -> true
    write_u32(0x0658612C, asm_movz_w(0, 1), expected=0x39418400)  # ProgressionData::get_IsWildCardTutorialComplete -> true
    write_u32(0x062C7B48, asm_movz_w(8, 1), expected=0x39418408)  # DestructibleCard::OnDestructibleBumped inlined +0x61 -> true
    print("  [5] Tutorials disabled (IsTutorialComplete, IsWildCardTutorialComplete & inlined DestructibleCard check -> true)")

    print(f"  Code cave used: {cave_pc - CAVE_START} / {CAVE_END - CAVE_START} bytes ({CAVE_START:#x}..{cave_pc:#x})")
    with open(dst_path, "wb") as f:
        f.write(buf)
    return {
        "sha256": hashlib.sha256(buf).hexdigest(),
        "size": len(buf),
        "helpers": helpers,
        "cave_end_used": cave_pc,
    }


def is_sig_file(name: str) -> bool:
    if not name.startswith("META-INF/"):
        return False
    base = name[len("META-INF/"):]
    if "/" in base:
        return False
    return base == "MANIFEST.MF" or base.endswith((".SF", ".RSA", ".DSA", ".EC"))


def repack_apk_streaming(src_apk: str, out_apk: str, override_paths: dict):
    with zipfile.ZipFile(src_apk, "r") as zin, open(src_apk, "rb") as raw_in, zipfile.ZipFile(out_apk, "w") as zout:
        for item in zin.infolist():
            if is_sig_file(item.filename):
                continue
            zi = zipfile.ZipInfo(item.filename, date_time=item.date_time)
            zi.compress_type = item.compress_type
            zi.external_attr = item.external_attr
            override_path = override_paths.get(item.filename)
            if override_path is not None:
                with open(override_path, "rb") as src_f, zout.open(zi, "w") as dst_f:
                    shutil.copyfileobj(src_f, dst_f, BUF_SIZE)
            elif item.filename == "lib/arm64-v8a/libapkvsource.so" and item.compress_type == zipfile.ZIP_STORED:
                # ApkVision overlaps libapkvsource.so over the leading bytes of the source APK;
                # read its exact raw STORED span directly so we emit a valid non-overlapping entry.
                raw_in.seek(item.header_offset)
                lh = raw_in.read(30)
                fn_len, ex_len = struct.unpack_from("<HH", lh, 26)
                raw_in.seek(item.header_offset + 30 + fn_len + ex_len)
                rem = item.file_size
                with zout.open(zi, "w") as dst_f:
                    while rem > 0:
                        chunk = raw_in.read(min(BUF_SIZE, rem))
                        if not chunk:
                            raise EOFError("Unexpected EOF reading libapkvsource.so")
                        dst_f.write(chunk)
                        rem -= len(chunk)
            else:
                with zin.open(item, "r") as src_f, zout.open(zi, "w") as dst_f:
                    shutil.copyfileobj(src_f, dst_f, BUF_SIZE)


def verify_readback(signed_apk: str, il2_info: dict, dex_info: dict):
    from capstone import Cs, CS_ARCH_ARM64, CS_MODE_ARM

    md = Cs(CS_ARCH_ARM64, CS_MODE_ARM)
    with zipfile.ZipFile(signed_apk, "r") as z:
        with z.open(LIB_IL2CPP, "r") as f:
            il2 = bytearray(f.read())
        with z.open(CLASSES_DEX, "r") as f:
            dex = bytearray(f.read())

    assert hashlib.sha256(il2).hexdigest() == il2_info["sha256"], "libil2cpp.so read-back SHA-256 mismatch"
    assert hashlib.sha256(dex).hexdigest() == dex_info["sha256"], "classes.dex read-back SHA-256 mismatch"
    assert bytes(dex[0x002B90A4:0x002B90A8]) == bytes.fromhex("28120000"), "classes.dex patch mismatch"
    assert bytes(dex[12:32]) == hashlib.sha1(dex[32:]).digest(), "classes.dex SHA-1 invalid"
    assert struct.unpack_from("<I", dex, 8)[0] == (zlib.adler32(dex[12:]) & 0xFFFFFFFF), "classes.dex Adler32 invalid"
    print(f"Verified read-back {LIB_IL2CPP} SHA-256: {il2_info['sha256']} ({len(il2):,} bytes)")
    print(f"Verified read-back {CLASSES_DEX} SHA-256: {dex_info['sha256']} (SignatureCheck.verifyIntegrity patched, DEX checksums valid)")

    il2_segs = parse_elf64_segs(il2)
    print("Disassembling code cave from final APK:")
    off = va_to_off(il2_segs, CAVE_START)
    cave_bytes = bytes(il2[off:off + (il2_info["cave_end_used"] - CAVE_START)])
    rev = {v: k for k, v in il2_info["helpers"].items()}
    for ins in md.disasm(cave_bytes, CAVE_START):
        if ins.address in rev:
            print(f"  <{rev[ins.address]}>:")
        print(f"    {ins.address:#010x}: {ins.mnemonic:8s} {ins.op_str}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--coin-mult", type=int, default=5)
    ap.add_argument("--xp-mult", type=int, default=1)
    ap.add_argument("--extra-draw", type=int, default=2)
    args = ap.parse_args()
    assert 1 <= args.coin_mult <= 127
    assert 1 <= args.xp_mult <= 127
    assert 0 <= args.extra_draw <= 5

    with open(os.path.join(DIR, "VERSION"), "r", encoding="utf-8") as f:
        version = f.read().strip()

    os.makedirs(OUT_DIR, exist_ok=True)
    signed_apk = os.path.join(OUT_DIR, f"VampireCrawlers_v1.7.1_mod{version}.apk")

    with tempfile.TemporaryDirectory(prefix="vc_build_") as tmp_dir:
        orig_il2 = os.path.join(tmp_dir, "libil2cpp_orig.so")
        patched_il2 = os.path.join(tmp_dir, "libil2cpp_patched.so")
        orig_dex = os.path.join(tmp_dir, "classes_orig.dex")
        patched_dex = os.path.join(tmp_dir, "classes_patched.dex")

        print(f"Extracting {LIB_IL2CPP} and {CLASSES_DEX} from source APK...")
        with zipfile.ZipFile(SRC_APK, "r") as zin:
            with zin.open(LIB_IL2CPP, "r") as sf, open(orig_il2, "wb") as df:
                shutil.copyfileobj(sf, df, BUF_SIZE)
            with zin.open(CLASSES_DEX, "r") as sf, open(orig_dex, "wb") as df:
                shutil.copyfileobj(sf, df, BUF_SIZE)

        print("Patching classes.dex...")
        dex_info = patch_classes_dex(orig_dex, patched_dex)
        os.remove(orig_dex)

        print("Patching libil2cpp.so...")
        il2_info = patch_libil2cpp(orig_il2, patched_il2, args)
        os.remove(orig_il2)

        raw_apk = os.path.join(tmp_dir, "raw.apk")
        aligned_apk = os.path.join(tmp_dir, "aligned.apk")

        print("Streaming raw APK repack...")
        repack_apk_streaming(SRC_APK, raw_apk, {LIB_IL2CPP: patched_il2, CLASSES_DEX: patched_dex})
        os.remove(patched_il2)
        os.remove(patched_dex)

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

        verify_readback(signed_apk, il2_info, dex_info)
        print(f"Done! Wrote: {signed_apk} ({os.path.getsize(signed_apk):,} bytes)")


if __name__ == "__main__":
    main()
