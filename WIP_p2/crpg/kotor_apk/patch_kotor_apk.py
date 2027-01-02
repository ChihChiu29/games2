#!/usr/bin/env python3
"""
Star Wars: Knights of the Old Republic v1.0.43 Android APK Patcher (ARM64).

Patches lib/arm64-v8a/libKOTOR.so inside star-wars-kotor-mod-1.0.43_apkvision.apk:
  1. 10x Credits (Player Only)   - CSWSCreature::AddGold @ 0x003FE0B0 (clamped to 999,999,999)
  2. 2x XP Gain                  - CSWSCreatureStats::AddExperience @ 0x0043A8DC (add w1, w8, w1, lsl #1)
  3. +2 Skill Points / Level-Up  - CSWCLevelUpStats::AddSkillPointsPerLevel @ 0x0025F030
  4. +25% Max Force Points (PC)  - CSWSCreature::GetMaxForcePoints @ 0x003E5744 (player party only)

Code cave: CSWGuiDebugMenu::ShowTestPattern @ 0x002EB6B0 (ret at +0, cave 0x002EB6B4..0x002EB713, 96 bytes used of 232).
Leaves classes*.dex and bundled .obb files 100% untouched.
"""

import argparse
import hashlib
import os
import shutil
import struct
import subprocess
import tempfile
import zipfile
from capstone import Cs, CS_ARCH_ARM64, CS_MODE_ARM

BUILD_TOOLS = "/home/chih/Android/Sdk/build-tools/36.1.0"
JAVA_HOME = "/home/chih/Tools/android-studio/jbr"
KEYSTORE = "/home/chih/Workspace/git/games2/game_mods/common/mod_debug.keystore"
KEY_ALIAS = "gamemods"
KEY_PASS = "android"

TARGET_SO = "lib/arm64-v8a/libKOTOR.so"

OFF_ADD_GOLD = 0x003FE0B0     # mov w21, w1 (0x2A0103F5)
OFF_ADD_XP = 0x0043A8DC       # add w1, w8, w1 (0x0B010101)
OFF_SKILL_PTS = 0x0025F030    # add w8, w9, w8 (0x0B080128)
OFF_MAX_FP = 0x003E5744       # mov w0, w20 (0x2A1403E0)

CAVE_HEAD = 0x002EB6B0        # CSWGuiDebugMenu::ShowTestPattern: sub sp, sp, #0x50 (0xD10143FF)
CAVE_GOLD = 0x002EB6B4        # 13 insns = 52 bytes (0x002EB6B4..0x002EB6E7)
CAVE_SKILL = 0x002EB6E8       # 3 insns  = 12 bytes (0x002EB6E8..0x002EB6F3)
CAVE_FP = 0x002EB6F4          # 7 insns  = 28 bytes (0x002EB6F4..0x002EB70F)


def encode_b(src: int, dst: int) -> int:
    diff = dst - src
    assert diff % 4 == 0 and -(1 << 27) <= diff < (1 << 27), f"B out of range: 0x{src:x} -> 0x{dst:x}"
    return 0x14000000 | ((diff >> 2) & 0x03FFFFFF)


def encode_b_cond(src: int, dst: int, cond: int) -> int:
    diff = dst - src
    assert diff % 4 == 0 and -(1 << 20) <= diff < (1 << 20), f"B.cond out of range: 0x{src:x} -> 0x{dst:x}"
    return 0x54000000 | (((diff >> 2) & 0x7FFFF) << 5) | (cond & 0xF)


def encode_cbz_w(rt: int, src: int, dst: int) -> int:
    diff = dst - src
    assert diff % 4 == 0 and -(1 << 20) <= diff < (1 << 20)
    return 0x34000000 | (((diff >> 2) & 0x7FFFF) << 5) | (rt & 0x1F)


def encode_add_w_imm(rd: int, rn: int, imm12: int) -> int:
    assert 0 <= imm12 <= 0xFFF
    return 0x11000000 | (imm12 << 10) | (rn << 5) | rd


def encode_movz_x(rd: int, imm16: int) -> int:
    assert 0 <= imm16 <= 0xFFFF
    return 0xD2800000 | (imm16 << 5) | rd


def patch_so(buf: bytearray, gold_mult: int, xp_shift: int, skill_bonus: int, fp_boost: bool) -> None:
    def check_word(off: int, expected: int, label: str) -> None:
        actual = struct.unpack_from("<I", buf, off)[0]
        if actual != expected:
            raise RuntimeError(f"{label} @ 0x{off:08x}: expected 0x{expected:08x}, got 0x{actual:08x}")

    def write_words(off: int, words: list[int]) -> None:
        for i, w in enumerate(words):
            struct.pack_into("<I", buf, off + i * 4, w)

    check_word(OFF_ADD_GOLD, 0x2A0103F5, "CSWSCreature::AddGold")
    check_word(OFF_ADD_XP, 0x0B010101, "CSWSCreatureStats::AddExperience")
    check_word(OFF_SKILL_PTS, 0x0B080128, "CSWCLevelUpStats::AddSkillPointsPerLevel")
    check_word(OFF_MAX_FP, 0x2A1403E0, "CSWSCreature::GetMaxForcePoints")
    check_word(CAVE_HEAD, 0xD10143FF, "CSWGuiDebugMenu::ShowTestPattern")

    # 0. Neutralize CSWGuiDebugMenu::ShowTestPattern with RET
    write_words(CAVE_HEAD, [0xD65F03C0])

    # 1. 10x Credits (Player Party Only, clamped to 999,999,999 = 0x3B9AC9FF)
    #    Preserves x0, live w8 ([x0, #0xe4c] player flag), x22, w23, w20. Uses x9, x10.
    if gold_mult != 1:
        gold_cave = [
            encode_cbz_w(8, CAVE_GOLD, CAVE_GOLD + 44),         # cbz w8, skip (non-player)
            0x7100003F,                                         # cmp w1, #0
            encode_b_cond(CAVE_GOLD + 8, CAVE_GOLD + 44, 13),   # b.le skip (non-positive)
            0x93407C29,                                         # sxtw x9, w1
            encode_movz_x(10, gold_mult),                       # movz x10, #gold_mult
            0x9B0A7D29,                                         # mul x9, x9, x10
            0xD2993FEA,                                         # movz x10, #0xc9ff
            0xF2A7734A,                                         # movk x10, #0x3b9a, lsl #16 (999,999,999)
            0xEB0A013F,                                         # cmp x9, x10
            0x9A89C149,                                         # csel x9, x10, x9, gt
            0x2A0903E1,                                         # mov w1, w9
            0x2A0103F5,                                         # mov w21, w1 (displaced)
            encode_b(CAVE_GOLD + 48, OFF_ADD_GOLD + 4),         # b 0x003FE0B4
        ]
        assert len(gold_cave) == 13
        write_words(CAVE_GOLD, gold_cave)
        write_words(OFF_ADD_GOLD, [encode_b(OFF_ADD_GOLD, CAVE_GOLD)])

    # 2. 2x XP Gain — add w1, w8, w1 -> add w1, w8, w1, lsl #1
    if xp_shift == 1:
        write_words(OFF_ADD_XP, [0x0B010501])  # add w1, w8, w1, lsl #1

    # 3. +2 Skill Points per Level-Up (Level 2..20)
    if skill_bonus != 0:
        skill_cave = [
            encode_add_w_imm(8, 8, skill_bonus),                # add w8, w8, #skill_bonus
            0x0B080128,                                         # add w8, w9, w8 (displaced)
            encode_b(CAVE_SKILL + 8, OFF_SKILL_PTS + 4),        # b 0x0025F034
        ]
        assert len(skill_cave) == 3
        write_words(CAVE_SKILL, skill_cave)
        write_words(OFF_SKILL_PTS, [encode_b(OFF_SKILL_PTS, CAVE_SKILL)])

    # 4. +25% Max Force Points (Player Party Only, [x19, #0xe4c] != 0)
    if fp_boost:
        fp_cave = [
            0x2A1403E0,                                         # mov w0, w20 (displaced)
            0x7100001F,                                         # cmp w0, #0
            encode_b_cond(CAVE_FP + 8, CAVE_FP + 24, 13),       # b.le done (non-Jedi / 0 FP)
            0xB94E4E68,                                         # ldr w8, [x19, #0xe4c]
            encode_cbz_w(8, CAVE_FP + 16, CAVE_FP + 24),        # cbz w8, done (enemy)
            0x0B800800,                                         # add w0, w0, w0, asr #2 (+25%)
            encode_b(CAVE_FP + 24, OFF_MAX_FP + 4),             # b 0x003E5748
        ]
        assert len(fp_cave) == 7
        write_words(CAVE_FP, fp_cave)
        write_words(OFF_MAX_FP, [encode_b(OFF_MAX_FP, CAVE_FP)])


def verify_disasm(buf: bytes) -> None:
    cs = Cs(CS_ARCH_ARM64, CS_MODE_ARM)
    print("\n=== Post-patch ARM64 disassembly read-back ===")
    for label, va, n in [
        ("CSWSCreature::AddGold hook", OFF_ADD_GOLD - 4, 4),
        ("CSWSCreatureStats::AddExperience hook", OFF_ADD_XP - 4, 4),
        ("CSWCLevelUpStats::AddSkillPointsPerLevel hook", OFF_SKILL_PTS - 4, 4),
        ("CSWSCreature::GetMaxForcePoints hook", OFF_MAX_FP - 4, 4),
        ("Code Cave (ShowTestPattern)", CAVE_HEAD, 24),
    ]:
        print(f"  [{label}]")
        for ins in cs.disasm(buf[va : va + n * 4], va):
            print(f"    0x{ins.address:08x}: {ins.mnemonic:8s} {ins.op_str}")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--input", required=True)
    ap.add_argument("--output", required=True)
    ap.add_argument("--gold-mult", type=int, default=10)
    ap.add_argument("--xp-shift", type=int, default=1)
    ap.add_argument("--skill-bonus", type=int, default=2)
    args = ap.parse_args()

    os.makedirs(os.path.dirname(os.path.abspath(args.output)), exist_ok=True)
    tmp_dir = tempfile.mkdtemp(prefix="kotor_patch_")
    try:
        unaligned = os.path.join(tmp_dir, "unaligned.apk")
        aligned = os.path.join(tmp_dir, "aligned.apk")

        print(f"[1/4] Reading & patching {TARGET_SO} from {args.input}...")
        with zipfile.ZipFile(args.input, "r") as zin:
            so_bytes = bytearray(zin.read(TARGET_SO))
            patch_so(so_bytes, args.gold_mult, args.xp_shift, args.skill_bonus, True)
            expected_sha = hashlib.sha256(so_bytes).hexdigest()

            print("[2/4] Repacking APK (streaming 4 MB chunks, pure ZIP32 <= 4 GiB)...")
            zipfile.ZIP64_LIMIT = 0xFFFFFFFF
            with zipfile.ZipFile(unaligned, "w", allowZip64=False) as zout:
                for info in zin.infolist():
                    if info.filename.startswith("META-INF/") and (
                        info.filename.endswith((".SF", ".RSA", ".DSA", ".EC"))
                        or info.filename == "META-INF/MANIFEST.MF"
                    ):
                        continue
                    zi = zipfile.ZipInfo(info.filename, date_time=info.date_time)
                    zi.compress_type = info.compress_type
                    zi.external_attr = info.external_attr
                    zi.flag_bits = info.flag_bits & ~0x8
                    if info.filename == TARGET_SO:
                        zout.writestr(zi, bytes(so_bytes), compress_type=info.compress_type)
                    else:
                        with zin.open(info, "r") as src, zout.open(zi, "w", force_zip64=False) as dst:
                            shutil.copyfileobj(src, dst, length=4 * 1024 * 1024)

        env = os.environ.copy()
        env["JAVA_HOME"] = JAVA_HOME
        env["PATH"] = f"{JAVA_HOME}/bin:{BUILD_TOOLS}:{env['PATH']}"

        print("[3/4] Running zipalign -p -f 4...")
        subprocess.run([f"{BUILD_TOOLS}/zipalign", "-p", "-f", "4", unaligned, aligned], check=True, env=env)

        print("[4/4] Signing with apksigner (v1/v2/v3)...")
        subprocess.run(
            [
                f"{BUILD_TOOLS}/apksigner", "sign",
                "--ks", KEYSTORE,
                "--ks-key-alias", KEY_ALIAS,
                "--ks-pass", f"pass:{KEY_PASS}",
                "--key-pass", f"pass:{KEY_PASS}",
                "--out", args.output,
                aligned,
            ],
            check=True,
            env=env,
        )
        idsig = args.output + ".idsig"
        if os.path.exists(idsig):
            os.remove(idsig)

        subprocess.run([f"{BUILD_TOOLS}/zipalign", "-c", "-p", "4", args.output], check=True, env=env)
        subprocess.run([f"{BUILD_TOOLS}/apksigner", "verify", "--verbose", args.output], check=True, env=env)
        with zipfile.ZipFile(args.output, "r") as zchk:
            out_so = zchk.read(TARGET_SO)
            actual_sha = hashlib.sha256(out_so).hexdigest()
            assert actual_sha == expected_sha, f"SHA-256 mismatch: {actual_sha} != {expected_sha}"
            print(f"\nVerified {TARGET_SO} SHA-256: {actual_sha}")
            verify_disasm(out_so)

        print(f"\nSUCCESS: {args.output} ({os.path.getsize(args.output):,} bytes)")
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)


if __name__ == "__main__":
    main()
