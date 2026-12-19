#!/usr/bin/env python3
"""Patch Dawncaster Android APK (v1.19.004, Unity IL2CPP v31 ARM64):
  1. 5x Gold Gain:
       PlayerHandler::ChangeGold @ 0x01922CAC (positive gains only, clamped to native 9999 cap)
  2. +1 Extra Card Draw per Turn & +1 Max Hand Size:
       CombatHandler::DrawPhase @ 0x017AE75C (add w0, w8, w21 -> +extra_draw)
       PlayerHandler::PlayerMaxHandsize @ 0x0191DA28 (add w0, w8, w9 -> +extra_draw)

Note: classes.dex SignatureCheck.verifyIntegrity already begins with return-void
in the source APK, and the original non-malicious ApkVision loader (libstub.so)
is kept 100% untouched.

Uses streaming 4 MB I/O, aligns with official `zipalign -p -f 4`, signs with
official `apksigner`, and verifies alignment, signature, and read-back ARM64 bytes.

Usage:
    python3 patch_dc_apk.py [--gold-mult 5] [--extra-draw 1]
"""
import argparse
import hashlib
import os
import shutil
import struct
import subprocess
import tempfile
import zipfile

DIR = os.path.dirname(os.path.abspath(__file__))
SRC_APK = os.path.join(DIR, "Dawncaster-v1.19.004-mod-apkvision.apk")
OUT_DIR = os.path.join(DIR, "release")
KEY_DIR = "/home/chih/Workspace/git/games2/game_mods/common"

BUILD_TOOLS = "/home/chih/Android/Sdk/build-tools/36.1.0"
JAVA_HOME = "/home/chih/Tools/android-studio/jbr"

LIB_IL2CPP = "lib/arm64-v8a/libil2cpp.so"
BUF_SIZE = 4 * 1024 * 1024

INSN_RET = 0xD65F03C0

# Code cave inside DebugScene::DebugFunction1 (0x017F9818 -> ret; cave 0x017F981C..0x017F9890 = 116 bytes)
# Verified: 0 external branches target 0x017F981C..0x017F9890
CAVE_START = 0x017F981C
CAVE_END = 0x017F9890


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
    assert diff % 4 == 0 and -(1 << 27) <= diff < (1 << 27)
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

    # Neutralize DebugScene::DebugFunction1 entry to host code cave
    write_u32(0x017F9818, INSN_RET, expected=0xF81D0FFE)

    cave_pc = CAVE_START
    helpers = {}

    def emit(word: int):
        nonlocal cave_pc
        assert cave_pc + 4 <= CAVE_END, f"Code cave overflow at {cave_pc:#x} (limit {CAVE_END:#x})"
        write_u32(cave_pc, word)
        cave_pc += 4

    # 1. 5x Gold Gain (PlayerHandler::ChangeGold @ 0x01922CAC; w1 = int amount)
    # Note: w8 holds the initialized flag checked immediately at 0x01922CB0 (tbnz w8, #0, ...),
    # so preserve w8! Scratch registers w9, w10 are completely free.
    if args.gold_mult > 1:
        h_gold = cave_pc
        helpers["helper_gold_mult"] = h_gold
        done_pc = h_gold + 7 * 4
        emit(asm_cmp_w_imm(1, 0))                     # cmp w1, #0
        emit(asm_b_cond(cave_pc, done_pc, 13))        # b.le done
        emit(asm_movz_w(9, args.gold_mult))           # mov w9, #gold_mult
        emit(0x9B297C29)                              # smull x9, w1, w9
        emit(asm_movz_w(10, 9999))                    # mov w10, #9999 (0x270f native cap)
        emit(0xEB0A013F)                              # cmp x9, x10
        emit(0x1A89C141)                              # csel w1, w10, w9, gt
        assert cave_pc == done_pc
        emit(0xB9000FE1)                              # displaced str w1, [sp, #0xc]
        emit(asm_b(cave_pc, 0x01922CB0))              # b 0x01922cb0
        write_u32(0x01922CAC, asm_b(0x01922CAC, h_gold), expected=0xB9000FE1)
        print(f"  [1] PlayerHandler::ChangeGold: {args.gold_mult}x Gold Gain (positive gains, clamped to 9999)")

    # 2. +1 Extra Card Draw per Turn & +1 Max Hand Size
    if args.extra_draw > 0:
        h_draw = cave_pc
        helpers["helper_draw_phase"] = h_draw
        emit(0x0B150100)                              # displaced add w0, w8, w21
        emit(asm_add_w_imm(0, 0, args.extra_draw))    # add w0, w0, #extra_draw
        emit(asm_b(cave_pc, 0x017AE760))              # b 0x017ae760
        write_u32(0x017AE75C, asm_b(0x017AE75C, h_draw), expected=0x0B150100)

        h_hand = cave_pc
        helpers["helper_max_hand"] = h_hand
        emit(0x0B090100)                              # displaced add w0, w8, w9
        emit(asm_add_w_imm(0, 0, args.extra_draw))    # add w0, w0, #extra_draw
        emit(asm_b(cave_pc, 0x0191DA2C))              # b 0x0191da2c
        write_u32(0x0191DA28, asm_b(0x0191DA28, h_hand), expected=0x0B090100)
        print(f"  [2] Card Draw & Hand Size: +{args.extra_draw} draw/turn & +{args.extra_draw} max hand size")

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
                    shutil.copyfileobj(src_f, dst_f, BUF_SIZE)
            else:
                with zin.open(item, "r") as src_f, zout.open(zi, "w") as dst_f:
                    shutil.copyfileobj(src_f, dst_f, BUF_SIZE)


def verify_readback(signed_apk: str, il2_info: dict):
    from capstone import Cs, CS_ARCH_ARM64, CS_MODE_ARM

    md = Cs(CS_ARCH_ARM64, CS_MODE_ARM)
    with zipfile.ZipFile(signed_apk, "r") as z:
        with z.open(LIB_IL2CPP, "r") as f:
            il2 = bytearray(f.read())

    assert hashlib.sha256(il2).hexdigest() == il2_info["sha256"], "libil2cpp.so read-back SHA-256 mismatch"
    print(f"Verified read-back {LIB_IL2CPP} SHA-256: {il2_info['sha256']} ({len(il2):,} bytes)")

    segs = parse_elf64_segs(il2)
    print("Disassembling code cave from final APK:")
    off = va_to_off(segs, CAVE_START)
    cave_bytes = bytes(il2[off:off + (il2_info["cave_end_used"] - CAVE_START)])
    rev = {v: k for k, v in il2_info["helpers"].items()}
    for ins in md.disasm(cave_bytes, CAVE_START):
        if ins.address in rev:
            print(f"  <{rev[ins.address]}>:")
        print(f"    {ins.address:#010x}: {ins.mnemonic:8s} {ins.op_str}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--gold-mult", type=int, default=5)
    ap.add_argument("--extra-draw", type=int, default=1)
    args = ap.parse_args()
    assert 1 <= args.gold_mult <= 127
    assert 0 <= args.extra_draw <= 5

    with open(os.path.join(DIR, "VERSION"), "r", encoding="utf-8") as f:
        version = f.read().strip()

    os.makedirs(OUT_DIR, exist_ok=True)
    signed_apk = os.path.join(OUT_DIR, f"Dawncaster_v1.19.004_mod{version}.apk")

    with tempfile.TemporaryDirectory(prefix="dc_build_") as tmp_dir:
        orig_il2 = os.path.join(tmp_dir, "libil2cpp_orig.so")
        patched_il2 = os.path.join(tmp_dir, "libil2cpp_patched.so")

        print(f"Extracting {LIB_IL2CPP} from source APK...")
        with zipfile.ZipFile(SRC_APK, "r") as zin:
            with zin.open(LIB_IL2CPP, "r") as sf, open(orig_il2, "wb") as df:
                shutil.copyfileobj(sf, df, BUF_SIZE)

        print("Patching libil2cpp.so...")
        il2_info = patch_libil2cpp(orig_il2, patched_il2, args)
        os.remove(orig_il2)

        raw_apk = os.path.join(tmp_dir, "raw.apk")
        aligned_apk = os.path.join(tmp_dir, "aligned.apk")

        print("Streaming raw APK repack...")
        repack_apk_streaming(SRC_APK, raw_apk, {LIB_IL2CPP: patched_il2})
        os.remove(patched_il2)

        print("Running official zipalign -p -f 4...")
        subprocess.run(
            [os.path.join(BUILD_TOOLS, "zipalign"), "-p", "-f", "4", raw_apk, aligned_apk],
            check=True,
        )
        os.remove(raw_apk)

        print("Signing with official apksigner...")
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

        verify_readback(signed_apk, il2_info)
        print(f"Done! Wrote: {signed_apk} ({os.path.getsize(signed_apk):,} bytes)")


if __name__ == "__main__":
    main()
