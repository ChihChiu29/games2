#!/usr/bin/env python3
"""Patch Vault of the Void Android APK (v2.6.55, GameMaker YYC ARM64):
  1. 5x Souls Gain:
       gml_Script_Souls_Increase @ 0x02067134 & 0x0206718C -> helper_souls_mult
       (multiplies positive REAL/INT32/INT64 soul gains by 5x via native YYRValue::operator+=)
  2. +1 Extra Card Draw per Turn:
       gml_Script_GameState_PlayerUpkeep @ 0x01BBDB00:
       mov x8, #0x4014000000000000 (5.0) -> mov x8, #0x4018000000000000 (6.0)
  3. +1 Max Energy Cap (5 -> 6, no free turn energy):
       obj_battle_ini_Create_0 @ 0x0216C510: energy_max 5.0 -> 6.0
  4. Free / Non-Consumed Potion Brews:
       gml_Script_Potion_Brew_Consume @ 0x0205F114:
       cbz w23, #0x0205F204 -> b #0x0205F274 (brewed potion triggers without being consumed)

Uses streaming 4 MB I/O, aligns with official `zipalign -p -f 4`, signs with
official `apksigner`, and verifies alignment, signature, and read-back ARM64 bytes.

Usage:
    python3 patch_votv_apk.py [--souls-mult 5]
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
SRC_APK = os.path.join(DIR, "Vault-of-the-Void-v2.6.55-unlocked-apkvision.apk")
OUT_DIR = os.path.join(DIR, "release")
KEY_DIR = "/home/chih/Workspace/git/games2/game_mods/common"

BUILD_TOOLS = "/home/chih/Android/Sdk/build-tools/36.1.0"
JAVA_HOME = "/home/chih/Tools/android-studio/jbr"

LIB_YOYO = "lib/arm64-v8a/libyoyo.so"
BUF_SIZE = 4 * 1024 * 1024

INSN_RET = 0xD65F03C0
PLT_RVALUE_PLUSEQ = 0x028C0690  # _ZN8YYRValuepLERKS_@plt

# Code cave inside gml_Script_Debug_Dump (0x01B0B67C -> ret; cave 0x01B0B680..0x01B0B780 = 256 bytes)
# Verified: 0 external branches target 0x01B0B680..0x01B0B740
CAVE_START = 0x01B0B680
CAVE_END = 0x01B0B780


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


def asm_bl(pc: int, target: int) -> int:
    diff = target - pc
    assert diff % 4 == 0 and -(1 << 27) <= diff < (1 << 27)
    return 0x94000000 | ((diff >> 2) & 0x03FFFFFF)


def asm_b_cond(pc: int, target: int, cond: int) -> int:
    diff = target - pc
    assert diff % 4 == 0 and -(1 << 20) <= diff < (1 << 20)
    return 0x54000000 | (((diff >> 2) & 0x7FFFF) << 5) | (cond & 0xF)


def asm_cbnz_w(rt: int, pc: int, target: int) -> int:
    diff = target - pc
    assert diff % 4 == 0 and -(1 << 20) <= diff < (1 << 20)
    return 0x35000000 | (((diff >> 2) & 0x7FFFF) << 5) | (rt & 0x1F)


def asm_movz_w(rd: int, imm16: int) -> int:
    assert 0 <= imm16 <= 0xFFFF
    return 0x52800000 | (imm16 << 5) | (rd & 0x1F)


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


def patch_libyoyo(src_path: str, dst_path: str, args) -> dict:
    with open(src_path, "rb") as f:
        buf = bytearray(f.read())
    segs = parse_elf64_segs(buf)

    def write_u32(va: int, word: int, expected: int = None):
        off = va_to_off(segs, va)
        if expected is not None:
            actual = struct.unpack_from("<I", buf, off)[0]
            assert actual == expected, f"Opcode mismatch at {va:#x}: got {actual:#010x}, expected {expected:#010x}"
        struct.pack_into("<I", buf, off, word)

    # Neutralize gml_Script_Debug_Dump entry to host code cave
    write_u32(0x01B0B67C, INSN_RET, expected=0xD10603FF)

    cave_pc = CAVE_START
    helpers = {}

    def emit(word: int):
        nonlocal cave_pc
        assert cave_pc + 4 <= CAVE_END, f"Code cave overflow at {cave_pc:#x} (limit {CAVE_END:#x})"
        write_u32(cave_pc, word)
        cave_pc += 4

    # 1. 5x Souls Gain (gml_Script_Souls_Increase @ 0x02067134 & 0x0206718C)
    # Calls native YYRValue::operator+= N times when argv[0] is positive REAL/INT32/INT64
    if args.souls_mult > 1:
        h_souls = cave_pc
        helpers["helper_souls_mult"] = h_souls
        # Layout (29 instructions):
        #   0: sub sp, sp, #0x20
        #   1: stp x19, x20, [sp]
        #   2: stp x21, x30, [sp, #0x10]
        #   3: mov x19, x0
        #   4: mov x20, x1
        #   5: mov w21, #1
        #   6: ldr w8, [x20, #0xc]
        #   7: and w8, w8, #0x1f
        #   8: cbnz w8, check_i32 (idx 13)
        #   9: ldr d0, [x20]
        #  10: fcmp d0, #0.0
        #  11: b.le loop (idx 22)
        #  12: b set_mult (idx 21)
        #  13: cmp w8, #7              ; check_i32
        #  14: b.ne check_i64 (idx 18)
        #  15: ldr w9, [x20]
        #  16: cmp w9, #0
        #  17: b.gt set_mult (idx 21)
        #  18: cmp w8, #10             ; check_i64
        #  19: b.ne loop (idx 22)
        #  20: ldr x9, [x20]
        #  21: cmp x9, #0
        #  22: b.le loop (idx 24)
        #  23: mov w21, #souls_mult    ; set_mult
        #  24: mov x0, x19             ; loop
        #  25: mov x1, x20
        #  26: bl PLT_RVALUE_PLUSEQ
        #  27: subs w21, w21, #1
        #  28: b.ne loop (idx 24)
        #  29: ldp x21, x30, [sp, #0x10]
        #  30: ldp x19, x20, [sp]
        #  31: add sp, sp, #0x20
        #  32: ret
        p_check_i32 = h_souls + 13 * 4
        p_check_i64 = h_souls + 18 * 4
        p_set_mult = h_souls + 23 * 4
        p_loop = h_souls + 24 * 4

        emit(0xD10083FF)                              # sub sp, sp, #0x20
        emit(0xA90053F3)                              # stp x19, x20, [sp]
        emit(0xA9017BF5)                              # stp x21, x30, [sp, #0x10]
        emit(0xAA0003F3)                              # mov x19, x0
        emit(0xAA0103F4)                              # mov x20, x1
        emit(asm_movz_w(21, 1))                       # mov w21, #1
        emit(0xB9400E88)                              # ldr w8, [x20, #0xc]
        emit(0x12001108)                              # and w8, w8, #0x1f
        emit(asm_cbnz_w(8, cave_pc, p_check_i32))     # cbnz w8, check_i32
        emit(0xFD400280)                              # ldr d0, [x20]
        emit(0x1E602008)                              # fcmp d0, #0.0
        emit(asm_b_cond(cave_pc, p_loop, 13))         # b.le loop
        emit(asm_b(cave_pc, p_set_mult))              # b set_mult
        assert cave_pc == p_check_i32
        emit(0x71001D1F)                              # cmp w8, #7 (VALUE_INT32)
        emit(asm_b_cond(cave_pc, p_check_i64, 1))     # b.ne check_i64
        emit(0xB9400289)                              # ldr w9, [x20]
        emit(0x7100013F)                              # cmp w9, #0
        emit(asm_b_cond(cave_pc, p_set_mult, 12))     # b.gt set_mult
        assert cave_pc == p_check_i64
        emit(0x7100291F)                              # cmp w8, #10 (VALUE_INT64)
        emit(asm_b_cond(cave_pc, p_loop, 1))          # b.ne loop
        emit(0xF9400289)                              # ldr x9, [x20]
        emit(0xF100013F)                              # cmp x9, #0
        emit(asm_b_cond(cave_pc, p_loop, 13))         # b.le loop
        assert cave_pc == p_set_mult
        emit(asm_movz_w(21, args.souls_mult))         # mov w21, #souls_mult
        assert cave_pc == p_loop
        emit(0xAA1303E0)                              # mov x0, x19
        emit(0xAA1403E1)                              # mov x1, x20
        emit(asm_bl(cave_pc, PLT_RVALUE_PLUSEQ))      # bl YYRValue::operator+=
        emit(0x710006B5)                              # subs w21, w21, #1
        emit(asm_b_cond(cave_pc, p_loop, 1))          # b.ne loop
        emit(0xA9417BF5)                              # ldp x21, x30, [sp, #0x10]
        emit(0xA94053F3)                              # ldp x19, x20, [sp]
        emit(0x910083FF)                              # add sp, sp, #0x20
        emit(INSN_RET)                                # ret

        write_u32(0x02067134, asm_bl(0x02067134, h_souls), expected=0x94216557)
        write_u32(0x0206718C, asm_bl(0x0206718C, h_souls), expected=0x94216541)
        print(f"  [1] gml_Script_Souls_Increase: {args.souls_mult}x Souls Gain (positive gains)")

    # 2. +1 Extra Card Draw per Turn (GameState_PlayerUpkeep @ 0x01BBDB00: 5.0 -> 6.0)
    write_u32(0x01BBDB00, 0xD2E80308, expected=0xD2E80288)  # mov x8, #0x4018000000000000 (6.0)
    print("  [2] gml_Script_GameState_PlayerUpkeep: +1 Card Draw per turn (hand refill 5 -> 6)")

    # 3. +1 Max Energy Cap (5 -> 6; no free turn energy)
    write_u32(0x0216C510, 0xD2E80308, expected=0xD2E80288)  # obj_battle_ini_Create_0: energy_max 5.0 -> 6.0
    print("  [3] Energy: +1 Max Energy cap (5 -> 6; turn energy refill left vanilla)")

    # 4. Free / Non-Consumed Potion Brews (Potion_Brew_Consume @ 0x0205F114)
    write_u32(0x0205F114, asm_b(0x0205F114, 0x0205F274), expected=0x34000797)
    print("  [4] gml_Script_Potion_Brew_Consume: Brewed potions are never consumed")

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


def verify_readback(signed_apk: str, yoyo_info: dict):
    from capstone import Cs, CS_ARCH_ARM64, CS_MODE_ARM

    md = Cs(CS_ARCH_ARM64, CS_MODE_ARM)
    with zipfile.ZipFile(signed_apk, "r") as z:
        with z.open(LIB_YOYO, "r") as f:
            yoyo = bytearray(f.read())

    assert hashlib.sha256(yoyo).hexdigest() == yoyo_info["sha256"], "libyoyo.so read-back SHA-256 mismatch"
    print(f"Verified read-back {LIB_YOYO} SHA-256: {yoyo_info['sha256']} ({len(yoyo):,} bytes)")

    segs = parse_elf64_segs(yoyo)
    for label, va in [
        ("CardDraw (6.0)", 0x01BBDB00),
        ("EnergyMax (6.0)", 0x0216C510),
        ("PotionBrewConsume", 0x0205F114),
    ]:
        off = va_to_off(segs, va)
        ins = next(md.disasm(bytes(yoyo[off:off + 4]), va))
        print(f"  Verified {label} @ {va:#010x}: {ins.mnemonic} {ins.op_str}")

    print("Disassembling code cave from final APK:")
    off = va_to_off(segs, CAVE_START)
    cave_bytes = bytes(yoyo[off:off + (yoyo_info["cave_end_used"] - CAVE_START)])
    rev = {v: k for k, v in yoyo_info["helpers"].items()}
    for ins in md.disasm(cave_bytes, CAVE_START):
        if ins.address in rev:
            print(f"  <{rev[ins.address]}>:")
        print(f"    {ins.address:#010x}: {ins.mnemonic:8s} {ins.op_str}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--souls-mult", type=int, default=5)
    args = ap.parse_args()
    assert 1 <= args.souls_mult <= 100

    with open(os.path.join(DIR, "VERSION"), "r", encoding="utf-8") as f:
        version = f.read().strip()

    os.makedirs(OUT_DIR, exist_ok=True)
    signed_apk = os.path.join(OUT_DIR, f"VaultOfTheVoid_v2.6.55_mod{version}.apk")

    with tempfile.TemporaryDirectory(prefix="votv_build_") as tmp_dir:
        orig_yoyo = os.path.join(tmp_dir, "libyoyo_orig.so")
        patched_yoyo = os.path.join(tmp_dir, "libyoyo_patched.so")

        print(f"Extracting {LIB_YOYO} from source APK...")
        with zipfile.ZipFile(SRC_APK, "r") as zin:
            with zin.open(LIB_YOYO, "r") as sf, open(orig_yoyo, "wb") as df:
                shutil.copyfileobj(sf, df, BUF_SIZE)

        print("Patching libyoyo.so...")
        yoyo_info = patch_libyoyo(orig_yoyo, patched_yoyo, args)
        os.remove(orig_yoyo)

        raw_apk = os.path.join(tmp_dir, "raw.apk")
        aligned_apk = os.path.join(tmp_dir, "aligned.apk")

        print("Streaming raw APK repack...")
        repack_apk_streaming(SRC_APK, raw_apk, {LIB_YOYO: patched_yoyo})
        os.remove(patched_yoyo)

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

        verify_readback(signed_apk, yoyo_info)
        print(f"Done! Wrote: {signed_apk} ({os.path.getsize(signed_apk):,} bytes)")


if __name__ == "__main__":
    main()
