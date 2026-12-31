#!/usr/bin/env python3
"""
Mewgenics (v2026.09.08) x86-64 PE Patcher (Mewgenics.exe).

Works on both PC and Android (via ch.plum.mewgenics x86-64 JIT launcher, which
imports Mewgenics.exe + resources.gpak and runs Mewgenics.exe directly).

Patches:
  1. 5x Coins (player only)    - Character::GainCoins @ 0x00114E63 + BattleReward @ 0x003B9223
  2. 3x Food gained            - BattleReward @ 0x003B9223 + WorldEventFood @ 0x0092C73F
  3. +2 Level-Up Rerolls       - LevelUpScreen @ 0x0037AB6D
  4. +2 Mana gained (players)  - Character::GainMana @ 0x0011443F

Code cave: .text tail padding @ RVA 0x00E3E690 (file off 0x00E3DA90, 368 bytes).
Updates .text VirtualSize from 0x00E3D684 to 0x00E3D800 (= SizeOfRawData) so
every PE loader (including Android JIT loaders) maps the cave from disk.
"""

import argparse
import hashlib
import os
import struct
import zipfile
from capstone import Cs, CS_ARCH_X86, CS_MODE_64

TEXT_VA = 0x00001000
TEXT_RAW = 0x00000400
TEXT_ORIG_VSZ = 0x00E3D684
TEXT_NEW_VSZ = 0x00E3D800

CAVE_RVA = 0x00E3E690  # file offset 0x00E3DA90 (368 bytes available to 0x00E3DC00)

RVA_GAIN_COINS = 0x00114E63    # 7B: 41 8b 88 48 01 00 00  mov ecx, [r8+0x148]
RVA_BATTLE_REWARD = 0x003B9223 # 5B: 01 1e 01 56 04        add [rsi], ebx; add [rsi+4], edx
RVA_EVENT_FOOD = 0x0092C73F    # 6B: 01 b8 4c 01 00 00     add [rax+0x14c], edi
RVA_LEVELUP_REROLL = 0x0037AB6D # 7B: 45 39 b7 e4 00 00 00 cmp [r15+0xe4], r14d
RVA_GAIN_MANA = 0x0011443F     # 6B: 8b 8f 18 0d 00 00     mov ecx, [rdi+0xd18]


def rva2off(rva: int) -> int:
    assert TEXT_VA <= rva < TEXT_VA + TEXT_NEW_VSZ
    return rva - TEXT_VA + TEXT_RAW


def jmp_rel32(src_rva: int, dst_rva: int) -> bytes:
    rel = dst_rva - (src_rva + 5)
    assert -(1 << 31) <= rel < (1 << 31)
    return b"\xE9" + struct.pack("<i", rel)


def patch_exe(buf: bytearray, coin_mult: int, food_mult: int, reroll_bonus: int, mana_bonus: int) -> dict[str, int]:
    # Verify PE header & .text section VirtualSize
    pe_off = struct.unpack_from("<I", buf, 0x3C)[0]
    assert buf[pe_off : pe_off + 4] == b"PE\x00\x00"
    opt_sz = struct.unpack_from("<H", buf, pe_off + 20)[0]
    sec0 = pe_off + 24 + opt_sz
    assert buf[sec0 : sec0 + 8] == b".text\x00\x00\x00"
    vsz, vaddr, rsz, roff = struct.unpack_from("<IIII", buf, sec0 + 8)
    assert (vsz, vaddr, rsz, roff) == (TEXT_ORIG_VSZ, TEXT_VA, TEXT_NEW_VSZ, TEXT_RAW), (
        f"Unexpected .text header: vsz=0x{vsz:x} va=0x{vaddr:x} rsz=0x{rsz:x} raw=0x{roff:x}"
    )

    # Verify cave is all zeros
    cave_off = rva2off(CAVE_RVA)
    cave_cap = TEXT_RAW + TEXT_NEW_VSZ - cave_off
    assert all(b == 0 for b in buf[cave_off : cave_off + cave_cap]), "Code cave not zeroed!"

    # Verify original bytes at all 5 hook sites
    expected = [
        (RVA_GAIN_COINS, bytes.fromhex("418b8848010000"), "GainCoins"),
        (RVA_BATTLE_REWARD, bytes.fromhex("011e015604"), "BattleReward"),
        (RVA_EVENT_FOOD, bytes.fromhex("01b84c010000"), "WorldEventFood"),
        (RVA_LEVELUP_REROLL, bytes.fromhex("4539b7e4000000"), "LevelUpRerolls"),
        (RVA_GAIN_MANA, bytes.fromhex("8b8f180d0000"), "GainMana"),
    ]
    for rva, exp, label in expected:
        o = rva2off(rva)
        got = bytes(buf[o : o + len(exp)])
        if got != exp:
            raise RuntimeError(f"{label} @ 0x{rva:08x}: expected {exp.hex()}, got {got.hex()}")

    # Bump .text VirtualSize to match SizeOfRawData (0x00E3D800) so all PE loaders map the cave
    struct.pack_into("<I", buf, sec0 + 8, TEXT_NEW_VSZ)

    cur = CAVE_RVA
    caves: dict[str, int] = {}

    def emit(code: bytes) -> int:
        nonlocal cur
        start = cur
        o = rva2off(cur)
        assert (cur - CAVE_RVA) + len(code) <= cave_cap, "Code cave overflow!"
        buf[o : o + len(code)] = code
        cur += len(code)
        return start

    # 1. GainCoins cave (5x positive coins on player path, updates [rbp+0x6f] popup too)
    if coin_mult != 1:
        assert 1 <= coin_mult <= 127
        max_safe_c = 0x7FFFFFFF // coin_mult
        c = bytearray()
        c += b"\x85\xD2"                                # test edx, edx
        c += b"\x7E\x0E"                                # jle +14 (skip to mov ecx, [r8+0x148])
        c += b"\x81\xFA" + struct.pack("<i", max_safe_c) # cmp edx, max_safe_c
        c += b"\x7F\x06"                                # jg +6
        c += bytes([0x6B, 0xD2, coin_mult])             # imul edx, edx, coin_mult
        c += b"\x89\x55\x6F"                            # mov [rbp+0x6f], edx
        c += bytes.fromhex("418b8848010000")            # mov ecx, [r8+0x148] (displaced)
        c += jmp_rel32(cur + len(c), RVA_GAIN_COINS + 7)
        caves["coins"] = emit(bytes(c))
        o = rva2off(RVA_GAIN_COINS)
        buf[o : o + 7] = jmp_rel32(RVA_GAIN_COINS, caves["coins"]) + b"\x90\x90"

    # 2. BattleReward cave (ebx = coins * coin_mult, edx = food * food_mult)
    if coin_mult != 1 or food_mult != 1:
        assert 1 <= coin_mult <= 127 and 1 <= food_mult <= 127
        max_safe_c = 0x7FFFFFFF // coin_mult
        max_safe_f = 0x7FFFFFFF // food_mult
        c = bytearray()
        if coin_mult != 1:
            c += b"\x85\xDB"                                # test ebx, ebx
            c += b"\x7E\x0B"                                # jle +11
            c += b"\x81\xFB" + struct.pack("<i", max_safe_c) # cmp ebx, max_safe_c
            c += b"\x7F\x03"                                # jg +3
            c += bytes([0x6B, 0xDB, coin_mult])             # imul ebx, ebx, coin_mult
        if food_mult != 1:
            c += b"\x85\xD2"                                # test edx, edx
            c += b"\x7E\x0B"                                # jle +11
            c += b"\x81\xFA" + struct.pack("<i", max_safe_f) # cmp edx, max_safe_f
            c += b"\x7F\x03"                                # jg +3
            c += bytes([0x6B, 0xD2, food_mult])             # imul edx, edx, food_mult
        c += bytes.fromhex("011e015604")                    # add [rsi], ebx; add [rsi+4], edx
        c += jmp_rel32(cur + len(c), RVA_BATTLE_REWARD + 5)
        caves["battle_reward"] = emit(bytes(c))
        o = rva2off(RVA_BATTLE_REWARD)
        buf[o : o + 5] = jmp_rel32(RVA_BATTLE_REWARD, caves["battle_reward"])

    # 3. WorldEventFood cave (edi = food * food_mult)
    if food_mult != 1:
        max_safe_f = 0x7FFFFFFF // food_mult
        c = bytearray()
        c += b"\x85\xFF"                                # test edi, edi
        c += b"\x7E\x0B"                                # jle +11
        c += b"\x81\xFF" + struct.pack("<i", max_safe_f) # cmp edi, max_safe_f
        c += b"\x7F\x03"                                # jg +3
        c += bytes([0x6B, 0xFF, food_mult])             # imul edi, edi, food_mult
        c += bytes.fromhex("01b84c010000")              # add [rax+0x14c], edi (displaced)
        c += jmp_rel32(cur + len(c), RVA_EVENT_FOOD + 6)
        caves["event_food"] = emit(bytes(c))
        o = rva2off(RVA_EVENT_FOOD)
        buf[o : o + 6] = jmp_rel32(RVA_EVENT_FOOD, caves["event_food"]) + b"\x90"

    # 4. LevelUpRerolls cave (+reroll_bonus rerolls before cmp [r15+0xe4], r14d; setg dl)
    if reroll_bonus != 0:
        assert 1 <= reroll_bonus <= 127
        c = bytearray()
        c += bytes([0x41, 0x83, 0x87, 0xE4, 0x00, 0x00, 0x00, reroll_bonus])  # add dword ptr [r15+0xe4], reroll_bonus
        c += bytes.fromhex("4539b7e4000000")            # cmp dword ptr [r15+0xe4], r14d (displaced, sets EFLAGS)
        c += jmp_rel32(cur + len(c), RVA_LEVELUP_REROLL + 7)
        caves["reroll"] = emit(bytes(c))
        o = rva2off(RVA_LEVELUP_REROLL)
        buf[o : o + 7] = jmp_rel32(RVA_LEVELUP_REROLL, caves["reroll"]) + b"\x90\x90"

    # 5. GainMana cave (+mana_bonus on positive mana gain for player cats [rdi+0xc94] != 0)
    if mana_bonus != 0:
        assert 1 <= mana_bonus <= 127
        c = bytearray()
        c += b"\x80\xBF\x94\x0C\x00\x00\x00"            # cmp byte ptr [rdi+0xc94], 0
        c += b"\x74\x07"                                # je +7 (skip to mov ecx, [rdi+0xd18])
        c += b"\x85\xD2"                                # test edx, edx
        c += b"\x7E\x03"                                # jle +3
        c += bytes([0x83, 0xC2, mana_bonus])            # add edx, mana_bonus
        c += bytes.fromhex("8b8f180d0000")              # mov ecx, [rdi+0xd18] (displaced)
        c += jmp_rel32(cur + len(c), RVA_GAIN_MANA + 6)
        caves["mana"] = emit(bytes(c))
        o = rva2off(RVA_GAIN_MANA)
        buf[o : o + 6] = jmp_rel32(RVA_GAIN_MANA, caves["mana"]) + b"\x90"

    caves["cave_end"] = cur
    return caves


def verify_disasm(buf: bytes, caves: dict[str, int]) -> None:
    cs = Cs(CS_ARCH_X86, CS_MODE_64)
    print("\n=== Post-patch x86-64 disassembly read-back ===")
    for label, rva, n in [
        ("GainCoins hook", RVA_GAIN_COINS, 10),
        ("BattleReward hook", RVA_BATTLE_REWARD, 12),
        ("WorldEventFood hook", RVA_EVENT_FOOD, 12),
        ("LevelUpRerolls hook", RVA_LEVELUP_REROLL, 12),
        ("GainMana hook", RVA_GAIN_MANA, 10),
    ]:
        print(f"  [{label}]")
        o = rva2off(rva)
        for ins in cs.disasm(buf[o : o + n], rva):
            print(f"    0x{ins.address:08x}: {ins.mnemonic:8s} {ins.op_str}")

    print(f"  [Code Cave 0x{CAVE_RVA:08x}..0x{caves['cave_end']:08x} ({caves['cave_end'] - CAVE_RVA} bytes)]")
    o = rva2off(CAVE_RVA)
    for ins in cs.disasm(buf[o : o + (caves["cave_end"] - CAVE_RVA)], CAVE_RVA):
        print(f"    0x{ins.address:08x}: {ins.mnemonic:8s} {ins.op_str}")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--input", required=True, help="Original Mewgenics.exe")
    ap.add_argument("--output-zip", required=True, help="Output zip containing modded Mewgenics.exe")
    ap.add_argument("--coin-mult", type=int, default=5)
    ap.add_argument("--food-mult", type=int, default=3)
    ap.add_argument("--reroll-bonus", type=int, default=2)
    ap.add_argument("--mana-bonus", type=int, default=2)
    args = ap.parse_args()

    os.makedirs(os.path.dirname(os.path.abspath(args.output_zip)), exist_ok=True)
    buf = bytearray(open(args.input, "rb").read())
    caves = patch_exe(buf, args.coin_mult, args.food_mult, args.reroll_bonus, args.mana_bonus)
    expected_sha = hashlib.sha256(buf).hexdigest()

    with zipfile.ZipFile(args.output_zip, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zout:
        zout.writestr("Mewgenics.exe", bytes(buf))

    # Read-back verification from final zip
    with zipfile.ZipFile(args.output_zip, "r") as zchk:
        assert zchk.testzip() is None
        out_exe = zchk.read("Mewgenics.exe")
        actual_sha = hashlib.sha256(out_exe).hexdigest()
        assert actual_sha == expected_sha
        print(f"Verified Mewgenics.exe SHA-256: {actual_sha}")
        verify_disasm(out_exe, caves)

    print(f"\nSUCCESS: {args.output_zip} ({os.path.getsize(args.output_zip):,} bytes)")


if __name__ == "__main__":
    main()
