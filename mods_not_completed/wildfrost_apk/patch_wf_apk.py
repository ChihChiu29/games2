#!/usr/bin/env python3
"""
Wildfrost v1.2.4 Android APK Patcher (ARM64 IL2CPP v31).

Patches lib/arm64-v8a/libil2cpp.so inside Wildfrost-v1.2.4-unlocked-apkvision.apk:
  1. 5x Blings (Gold)           - Character::GainGold @ 0x00F55DE4 (positive gains only, int32-clamped)
  2. +1 Hand Size / Draw        - Events::GetHandSize @ 0x00E9004C (6 -> 7)
  3. +1 Charm Slot per Card     - CardUpgradeData::CheckSlots @ 0x00E6BF04 (3 -> 4 for charmable cards)
  4. +1 Companion Limit         - PlayerData::.ctor @ 0x00E32064 (3 -> 4 active companions)

Code cave: CommandBattleWin::Run @ 0x00F66B58 (ret at +0, cave at 0x00F66B5C..0x00F66BA0).
Leaves classes.dex (SignatureCheck.verifyIntegrity already return-void) and libstub.so untouched.
"""

import argparse
import hashlib
import os
import shutil
import struct
import subprocess
import sys
import tempfile
import zipfile
from capstone import Cs, CS_ARCH_ARM64, CS_MODE_ARM

BUILD_TOOLS = "/home/chih/Android/Sdk/build-tools/36.1.0"
JAVA_HOME = "/home/chih/Tools/android-studio/jbr"
KEYSTORE = "/home/chih/Workspace/git/games2/game_mods/common/mod_debug.keystore"
KEY_ALIAS = "gamemods"
KEY_PASS = "android"

TARGET_SO = "lib/arm64-v8a/libil2cpp.so"

# Verified ARM64 patch sites (file offset == VA for .text PT_LOAD)
OFF_GAIN_GOLD = 0x00F55DE4      # Character::GainGold: mov w20, w1 (0x2A0103F4)
OFF_HAND_SIZE = 0x00E9004C      # Events::GetHandSize: mov w0, w19 (0x2A1303E0)
OFF_CHECK_SLOTS = 0x00E6BF04    # CardUpgradeData::CheckSlots: cmp w20, w19 (0x6B13029F)
OFF_COMP_LIMIT = 0x00E32064     # PlayerData::.ctor: mov w8, #3 (0x52800068)

CAVE_HEAD = 0x00F66B58          # CommandBattleWin::Run: str x22, [sp, #-0x30]! (0xF81D0FF6)
CAVE_GOLD = 0x00F66B5C          # 12 insns = 48 bytes (0x00F66B5C..0x00F66B8B)
CAVE_CHARM = 0x00F66B8C         # 5 insns  = 20 bytes (0x00F66B8C..0x00F66B9F)


def encode_b(src: int, dst: int) -> int:
    diff = dst - src
    assert diff % 4 == 0 and -(1 << 27) <= diff < (1 << 27), f"B out of range: 0x{src:x} -> 0x{dst:x}"
    return 0x14000000 | ((diff >> 2) & 0x03FFFFFF)


def encode_b_cond(src: int, dst: int, cond: int) -> int:
    diff = dst - src
    assert diff % 4 == 0 and -(1 << 20) <= diff < (1 << 20), f"B.cond out of range: 0x{src:x} -> 0x{dst:x}"
    return 0x54000000 | (((diff >> 2) & 0x7FFFF) << 5) | (cond & 0xF)


def encode_add_w_imm(rd: int, rn: int, imm12: int) -> int:
    assert 0 <= imm12 <= 0xFFF
    return 0x11000000 | (imm12 << 10) | (rn << 5) | rd


def encode_movz_w(rd: int, imm16: int) -> int:
    assert 0 <= imm16 <= 0xFFFF
    return 0x52800000 | (imm16 << 5) | rd


def encode_movz_x(rd: int, imm16: int) -> int:
    assert 0 <= imm16 <= 0xFFFF
    return 0xD2800000 | (imm16 << 5) | rd


def patch_il2cpp(buf: bytearray, gold_mult: int, hand_bonus: int, charm_bonus: int, comp_bonus: int) -> None:
    def check_word(off: int, expected: int, label: str) -> None:
        actual = struct.unpack_from("<I", buf, off)[0]
        if actual != expected:
            raise RuntimeError(f"{label} @ 0x{off:08x}: expected 0x{expected:08x}, got 0x{actual:08x}")

    def write_words(off: int, words: list[int]) -> None:
        for i, w in enumerate(words):
            struct.pack_into("<I", buf, off + i * 4, w)

    # Verify original opcodes before patching
    check_word(OFF_GAIN_GOLD, 0x2A0103F4, "Character::GainGold")
    check_word(OFF_HAND_SIZE, 0x2A1303E0, "Events::GetHandSize")
    check_word(OFF_CHECK_SLOTS, 0x6B13029F, "CardUpgradeData::CheckSlots")
    check_word(OFF_COMP_LIMIT, 0x52800068, "PlayerData::.ctor")
    check_word(CAVE_HEAD, 0xF81D0FF6, "CommandBattleWin::Run")

    # 0. Neutralize CommandBattleWin::Run with RET at 0x00F66B58
    write_words(CAVE_HEAD, [0xD65F03C0])  # ret

    # 1. 5x Blings (Gold) — Character::GainGold @ 0x00F55DE4 -> CAVE_GOLD
    #    Preserves x0, w8 (init flag), x21, sp, lr. Uses scratch x9, x10.
    if gold_mult != 1:
        gold_cave = [
            0x7100003F,                                     # cmp w1, #0
            encode_b_cond(CAVE_GOLD + 4, CAVE_GOLD + 40, 13),  # b.le +36 (to mov w20, w1)
            0x93407C29,                                     # sxtw x9, w1
            encode_movz_x(10, gold_mult),                   # movz x10, #gold_mult
            0x9B0A7D29,                                     # mul x9, x9, x10
            0xD29FFFEA,                                     # movz x10, #0xffff
            0xF2AFFFEA,                                     # movk x10, #0x7fff, lsl #16 (0x7fffffff)
            0xEB0A013F,                                     # cmp x9, x10
            0x9A89C149,                                     # csel x9, x10, x9, gt
            0x2A0903E1,                                     # mov w1, w9
            0x2A0103F4,                                     # mov w20, w1 (displaced)
            encode_b(CAVE_GOLD + 44, OFF_GAIN_GOLD + 4),    # b 0x00F55DE8
        ]
        assert len(gold_cave) == 12
        write_words(CAVE_GOLD, gold_cave)
        write_words(OFF_GAIN_GOLD, [encode_b(OFF_GAIN_GOLD, CAVE_GOLD)])

    # 2. +1 Hand Size / Draw — Events::GetHandSize @ 0x00E9004C
    if hand_bonus != 0:
        write_words(OFF_HAND_SIZE, [encode_add_w_imm(0, 19, hand_bonus)])  # add w0, w19, #hand_bonus

    # 3. +1 Charm Slot per Card — CardUpgradeData::CheckSlots @ 0x00E6BF04 -> CAVE_CHARM
    #    Only reached for type == 1 (Charm). Preserves 0-slot uncharmable cards (w19 <= 0).
    if charm_bonus != 0:
        charm_cave = [
            0x7100027F,                                         # cmp w19, #0
            encode_b_cond(CAVE_CHARM + 4, CAVE_CHARM + 12, 13), # b.le +8 (skip add if w19 <= 0)
            encode_add_w_imm(19, 19, charm_bonus),              # add w19, w19, #charm_bonus
            0x6B13029F,                                         # cmp w20, w19 (displaced, sets NZCV)
            encode_b(CAVE_CHARM + 16, OFF_CHECK_SLOTS + 4),     # b 0x00E6BF08 (b.lt #0xe6bfc0)
        ]
        assert len(charm_cave) == 5
        write_words(CAVE_CHARM, charm_cave)
        write_words(OFF_CHECK_SLOTS, [encode_b(OFF_CHECK_SLOTS, CAVE_CHARM)])

    # 4. +1 Companion Limit — PlayerData::.ctor @ 0x00E32064 (mov w8, #3 -> mov w8, #(3 + comp_bonus))
    if comp_bonus != 0:
        write_words(OFF_COMP_LIMIT, [encode_movz_w(8, 3 + comp_bonus)])


def verify_disasm(buf: bytes) -> None:
    cs = Cs(CS_ARCH_ARM64, CS_MODE_ARM)
    print("\n=== Post-patch ARM64 disassembly read-back ===")
    for label, va, n in [
        ("Character::GainGold hook", OFF_GAIN_GOLD - 4, 4),
        ("Events::GetHandSize hook", OFF_HAND_SIZE - 4, 4),
        ("CardUpgradeData::CheckSlots hook", OFF_CHECK_SLOTS - 4, 4),
        ("PlayerData::.ctor hook", OFF_COMP_LIMIT - 4, 4),
        ("Code Cave (CommandBattleWin::Run)", CAVE_HEAD, 18),
    ]:
        print(f"  [{label}]")
        for ins in cs.disasm(buf[va : va + n * 4], va):
            print(f"    0x{ins.address:08x}: {ins.mnemonic:8s} {ins.op_str}")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--input", required=True)
    ap.add_argument("--output", required=True)
    ap.add_argument("--gold-mult", type=int, default=5)
    ap.add_argument("--hand-bonus", type=int, default=1)
    ap.add_argument("--charm-bonus", type=int, default=1)
    ap.add_argument("--comp-bonus", type=int, default=1)
    args = ap.parse_args()

    os.makedirs(os.path.dirname(os.path.abspath(args.output)), exist_ok=True)
    tmp_dir = tempfile.mkdtemp(prefix="wf_patch_")
    try:
        unaligned = os.path.join(tmp_dir, "unaligned.apk")
        aligned = os.path.join(tmp_dir, "aligned.apk")

        print(f"[1/4] Reading & patching {TARGET_SO} from {args.input}...")
        with zipfile.ZipFile(args.input, "r") as zin:
            so_bytes = bytearray(zin.read(TARGET_SO))
            patch_il2cpp(so_bytes, args.gold_mult, args.hand_bonus, args.charm_bonus, args.comp_bonus)
            expected_sha = hashlib.sha256(so_bytes).hexdigest()

            print(f"[2/4] Repacking APK (streaming 4 MB chunks)...")
            with zipfile.ZipFile(unaligned, "w") as zout:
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
                        with zin.open(info, "r") as src, zout.open(zi, "w") as dst:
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

        # Read-back verification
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
