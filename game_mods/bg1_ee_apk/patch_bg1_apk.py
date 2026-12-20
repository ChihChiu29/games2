#!/usr/bin/env python3
"""
Baldur's Gate: Enhanced Edition v2.6.6.13 Android APK Patcher (ARM64).

Patches lib/arm64-v8a/libBaldursGate.so inside Baldurs-Gate-v2.6.6.13-unlocked-apkvision.apk:
  1. 10x Gold Gain            - CInfGame::AddPartyGold @ 0x00783430 (positive gains only, int32-clamped)
  2. 2x XP Gain               - CInfGame::AddPartyXP @ 0x00797884 (lsl w21, w1, #1)
  3. Remove XP Cap            - CRuleTables::GetXPCap @ 0x00743964 (mov w0, #-1)
  4. 10x Carry Weight         - CGameSprite::GetMaxEncumbrance @ 0x008E6DA4 (mul by 10)
  5. 100% Spell Scribing      - CGameEffectLearnSpell::ApplyEffect @ 0x00683980 (nop fail branch)

Code cave: CLUACheats::CowKill @ 0x006C9EA4 (ret at +0, cave 0x006C9EA8..0x006C9EE7, 64 bytes used of 124).
Leaves classes*.dex, libAPKVISION.so, and bundled .obb files 100% untouched.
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

TARGET_SO = "lib/arm64-v8a/libBaldursGate.so"

# Verified ARM64 patch sites (file offset == VA for executable PT_LOAD 0x53c000..0xc09100)
OFF_ADD_GOLD = 0x00783430     # mov w19, w1 (0x2A0103F3)
OFF_ADD_XP = 0x00797884       # mov w21, w1 (0x2A0103F5)
OFF_XP_CAP = 0x00743964       # mov w0, w19 (0x2A1303E0)
OFF_ENCUMB = 0x008E6DA4       # add w0, w9, w8 (0x0B080120)
OFF_LEARN_SPELL = 0x00683980  # b.gt #0x683a70 (0x5400078C)

CAVE_HEAD = 0x006C9EA4        # CLUACheats::CowKill: sub sp, sp, #0x30 (0xD100C3FF)
CAVE_GOLD = 0x006C9EA8        # 12 insns = 48 bytes (0x006C9EA8..0x006C9ED7)
CAVE_ENCUMB = 0x006C9ED8      # 4 insns  = 16 bytes (0x006C9ED8..0x006C9EE7)


def encode_b(src: int, dst: int) -> int:
    diff = dst - src
    assert diff % 4 == 0 and -(1 << 27) <= diff < (1 << 27), f"B out of range: 0x{src:x} -> 0x{dst:x}"
    return 0x14000000 | ((diff >> 2) & 0x03FFFFFF)


def encode_b_cond(src: int, dst: int, cond: int) -> int:
    diff = dst - src
    assert diff % 4 == 0 and -(1 << 20) <= diff < (1 << 20), f"B.cond out of range: 0x{src:x} -> 0x{dst:x}"
    return 0x54000000 | (((diff >> 2) & 0x7FFFF) << 5) | (cond & 0xF)


def encode_movz_w(rd: int, imm16: int) -> int:
    assert 0 <= imm16 <= 0xFFFF
    return 0x52800000 | (imm16 << 5) | rd


def encode_movz_x(rd: int, imm16: int) -> int:
    assert 0 <= imm16 <= 0xFFFF
    return 0xD2800000 | (imm16 << 5) | rd


def patch_so(buf: bytearray, gold_mult: int, xp_shift: int, remove_xp_cap: bool, encumb_mult: int, scribe_100: bool) -> None:
    def check_word(off: int, expected: int, label: str) -> None:
        actual = struct.unpack_from("<I", buf, off)[0]
        if actual != expected:
            raise RuntimeError(f"{label} @ 0x{off:08x}: expected 0x{expected:08x}, got 0x{actual:08x}")

    def write_words(off: int, words: list[int]) -> None:
        for i, w in enumerate(words):
            struct.pack_into("<I", buf, off + i * 4, w)

    check_word(OFF_ADD_GOLD, 0x2A0103F3, "CInfGame::AddPartyGold")
    check_word(OFF_ADD_XP, 0x2A0103F5, "CInfGame::AddPartyXP")
    check_word(OFF_XP_CAP, 0x2A1303E0, "CRuleTables::GetXPCap")
    check_word(OFF_ENCUMB, 0x0B080120, "CGameSprite::GetMaxEncumbrance")
    check_word(OFF_LEARN_SPELL, 0x5400078C, "CGameEffectLearnSpell::ApplyEffect")
    check_word(CAVE_HEAD, 0xD100C3FF, "CLUACheats::CowKill")

    # 0. Neutralize CLUACheats::CowKill with RET
    write_words(CAVE_HEAD, [0xD65F03C0])

    # 1. 10x Gold Gain — CInfGame::AddPartyGold @ 0x00783430 -> CAVE_GOLD
    #    Preserves x0 and live x8! Uses scratch x9, x10.
    if gold_mult != 1:
        gold_cave = [
            0x7100003F,                                     # cmp w1, #0
            encode_b_cond(CAVE_GOLD + 4, CAVE_GOLD + 40, 13),  # b.le +36 (to mov w19, w1)
            0x93407C29,                                     # sxtw x9, w1
            encode_movz_x(10, gold_mult),                   # movz x10, #gold_mult
            0x9B0A7D29,                                     # mul x9, x9, x10
            0xD29FFFEA,                                     # movz x10, #0xffff
            0xF2AFFFEA,                                     # movk x10, #0x7fff, lsl #16 (0x7fffffff)
            0xEB0A013F,                                     # cmp x9, x10
            0x9A89C149,                                     # csel x9, x10, x9, gt
            0x2A0903E1,                                     # mov w1, w9
            0x2A0103F3,                                     # mov w19, w1 (displaced)
            encode_b(CAVE_GOLD + 44, OFF_ADD_GOLD + 4),     # b 0x00783434
        ]
        assert len(gold_cave) == 12
        write_words(CAVE_GOLD, gold_cave)
        write_words(OFF_ADD_GOLD, [encode_b(OFF_ADD_GOLD, CAVE_GOLD)])

    # 2. 2x XP Gain — CInfGame::AddPartyXP @ 0x00797884 (lsl w21, w1, #1)
    if xp_shift == 1:
        write_words(OFF_ADD_XP, [0x531F7835])  # lsl w21, w1, #1

    # 3. Remove XP Cap — CRuleTables::GetXPCap @ 0x00743964 (mov w0, #-1)
    if remove_xp_cap:
        write_words(OFF_XP_CAP, [0x12800000])  # mov w0, #-1

    # 4. 10x Carry Weight — CGameSprite::GetMaxEncumbrance @ 0x008E6DA4 -> CAVE_ENCUMB
    if encumb_mult != 1:
        enc_cave = [
            0x0B080120,                                     # add w0, w9, w8 (displaced)
            encode_movz_w(8, encumb_mult),                  # mov w8, #encumb_mult
            0x1B087C00,                                     # mul w0, w0, w8
            encode_b(CAVE_ENCUMB + 12, OFF_ENCUMB + 4),     # b 0x008E6DA8
        ]
        assert len(enc_cave) == 4
        write_words(CAVE_ENCUMB, enc_cave)
        write_words(OFF_ENCUMB, [encode_b(OFF_ENCUMB, CAVE_ENCUMB)])

    # 5. 100% Spell Scribing — CGameEffectLearnSpell::ApplyEffect @ 0x00683980 (nop)
    if scribe_100:
        write_words(OFF_LEARN_SPELL, [0xD503201F])  # nop


def verify_disasm(buf: bytes) -> None:
    cs = Cs(CS_ARCH_ARM64, CS_MODE_ARM)
    print("\n=== Post-patch ARM64 disassembly read-back ===")
    for label, va, n in [
        ("CInfGame::AddPartyGold hook", OFF_ADD_GOLD - 4, 4),
        ("CInfGame::AddPartyXP hook", OFF_ADD_XP - 4, 4),
        ("CRuleTables::GetXPCap hook", OFF_XP_CAP - 4, 4),
        ("CGameSprite::GetMaxEncumbrance hook", OFF_ENCUMB - 4, 4),
        ("CGameEffectLearnSpell hook", OFF_LEARN_SPELL - 4, 4),
        ("Code Cave (CLUACheats::CowKill)", CAVE_HEAD, 17),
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
    ap.add_argument("--encumb-mult", type=int, default=10)
    args = ap.parse_args()

    os.makedirs(os.path.dirname(os.path.abspath(args.output)), exist_ok=True)
    tmp_dir = tempfile.mkdtemp(prefix="bg1_patch_")
    try:
        unaligned = os.path.join(tmp_dir, "unaligned.apk")
        aligned = os.path.join(tmp_dir, "aligned.apk")

        print(f"[1/4] Reading & patching {TARGET_SO} from {args.input}...")
        with zipfile.ZipFile(args.input, "r") as zin:
            so_bytes = bytearray(zin.read(TARGET_SO))
            patch_so(so_bytes, args.gold_mult, args.xp_shift, True, args.encumb_mult, True)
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
