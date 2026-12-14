#!/usr/bin/env python3
"""Build Atmosphere/Eden toggleable cheat (.txt + .zip) for EDF 4.1
(Title ID 0100C7B013D18000, Build ID 558DE7475453A1C9824936E9EE69E6121FFED5CE).

Works directly on the UNMODIFIED Edf4.1.xci:
  - [EDF5-Style Weapon Drops (50% Current / 50% Other 3 Classes)]
"""
import os
import struct
import zipfile
import capstone
import keystone

TITLE_ID = "0100C7B013D18000"
CHEAT_BID = "558DE7475453A1C9"  # First 16 hex chars of Build ID
CAVE_VA = 0x3B21F4              # Inside libcurl Curl_flush_cookies COOKIEJAR writer (0x3b21f4..0x3b2314, 288B)
ROLL_DROPS_VA = 0x52E9FC
HOOK1_VA = 0x7349D0  # Online P1
HOOK2_VA = 0x734C5C  # Offline 1P / 2P split-screen
HOOK3_VA = 0x734F08  # Online P2+

ASM = f"""
    sub sp, sp, #0x80
    stp d8, d9, [sp, #0x00]
    stp x29, x30, [sp, #0x10]
    add x29, sp, #0x10
    stp x19, x20, [sp, #0x20]
    stp x21, x22, [sp, #0x30]
    str x23, [sp, #0x40]

    mov x19, x0              // result_list
    and w20, w1, #3          // cur_class (0..3)
    mov x21, x2              // num_boxes
    mov x22, x3              // &rng_seed
    mov v8.16b, v0.16b       // min_lv
    mov v9.16b, v1.16b       // max_lv

    // Zero counts[4] at [sp, #0x60..0x7f]
    stp xzr, xzr, [sp, #0x60]
    stp xzr, xzr, [sp, #0x70]

    cbz x21, done

    // Load RNG seed and Knuth 64-bit LCG multiplier 0x5851f42d4c957f2d
    ldr x8, [x22]
    movz x9, #0x7f2d
    movk x9, #0x4c95, lsl #16
    movk x9, #0xf42d, lsl #32
    movk x9, #0x5851, lsl #48
    mov x10, #1
    mov x11, x21
    add x15, sp, #0x60
    mov w14, #3

roll_loop:
    madd x8, x8, x9, x10
    lsr x12, x8, #32
    tbnz w12, #0, other_class
    mov w13, w20
    b inc_count

other_class:
    lsr w12, w12, #1
    udiv w16, w12, w14
    msub w12, w16, w14, w12  // 0, 1, or 2
    add w12, w12, #1         // 1, 2, or 3
    add w13, w20, w12
    and w13, w13, #3

inc_count:
    ldr x16, [x15, x13, lsl #3]
    add x16, x16, #1
    str x16, [x15, x13, lsl #3]
    subs x11, x11, #1
    b.ne roll_loop

    str x8, [x22]

    // Call original RollWeaponDrops for each class with count > 0
    mov w23, #0
call_loop:
    add x15, sp, #0x60
    ldr x2, [x15, x23, lsl #3]
    cbz x2, next_class
    mov x0, x19
    mov w1, w23
    mov x3, x22
    mov v0.16b, v8.16b
    mov v1.16b, v9.16b
    bl #{ROLL_DROPS_VA}

next_class:
    add w23, w23, #1
    cmp w23, #4
    b.lo call_loop

done:
    ldr x23, [sp, #0x40]
    ldp x21, x22, [sp, #0x30]
    ldp x19, x20, [sp, #0x20]
    ldp x29, x30, [sp, #0x10]
    ldp d8, d9, [sp, #0x00]
    add sp, sp, #0x80
    ret
"""


def encode_bl(pc, target):
    diff = target - pc
    assert diff % 4 == 0 and -(1 << 27) <= diff < (1 << 27)
    return 0x94000000 | ((diff >> 2) & 0x03FFFFFF)


def main():
    with open("/home/chih/Workspace/git/games2/myedf/work/edf41_exefs/main.dec.bin", "rb") as f:
        f.seek(HOOK1_VA)
        orig1 = struct.unpack("<I", f.read(4))[0]
        f.seek(HOOK2_VA)
        orig2 = struct.unpack("<I", f.read(4))[0]
        f.seek(HOOK3_VA)
        orig3 = struct.unpack("<I", f.read(4))[0]
    assert orig1 == encode_bl(HOOK1_VA, ROLL_DROPS_VA), f"Hook1 orig mismatch: {hex(orig1)}"
    assert orig2 == encode_bl(HOOK2_VA, ROLL_DROPS_VA), f"Hook2 orig mismatch: {hex(orig2)}"
    assert orig3 == encode_bl(HOOK3_VA, ROLL_DROPS_VA), f"Hook3 orig mismatch: {hex(orig3)}"

    ks = keystone.Ks(keystone.KS_ARCH_ARM64, keystone.KS_MODE_LITTLE_ENDIAN)
    enc, cnt = ks.asm(ASM, CAVE_VA)
    cave_bytes = bytes(enc)
    assert len(cave_bytes) <= 0x120, f"Cave overflow: {len(cave_bytes)} > 288"
    print(f"Assembled {cnt} instructions ({len(cave_bytes)}/288 bytes) at {CAVE_VA:#x}..{CAVE_VA + len(cave_bytes):#x}")

    hook1 = encode_bl(HOOK1_VA, CAVE_VA)
    hook2 = encode_bl(HOOK2_VA, CAVE_VA)
    hook3 = encode_bl(HOOK3_VA, CAVE_VA)
    md = capstone.Cs(capstone.CS_ARCH_ARM64, capstone.CS_MODE_ARM)
    for va, w in [(HOOK1_VA, hook1), (HOOK2_VA, hook2), (HOOK3_VA, hook3)]:
        ins = next(md.disasm(struct.pack("<I", w), va))
        print(f"Hook {va:#x}: {ins.mnemonic} {ins.op_str} (word={w:#010x})")

    lines = [
        "[EDF5-Style Weapon Drops (50% Cur / 50% Other)]",
        f"14050000 {HOOK2_VA:08X} {orig2:08X}",
    ]
    for off in range(0, len(cave_bytes), 4):
        word = struct.unpack_from("<I", cave_bytes, off)[0]
        lines.append(f"04000000 {CAVE_VA + off:08X} {word:08X}")
    lines.append(f"04000000 {HOOK1_VA:08X} {hook1:08X}")
    lines.append(f"04000000 {HOOK2_VA:08X} {hook2:08X}")
    lines.append(f"04000000 {HOOK3_VA:08X} {hook3:08X}")
    lines.append("20000000")
    lines.append("")

    cheat_txt = "\n".join(lines)
    out_dir = "/home/chih/Workspace/git/games2/myedf/release/edf41_edf5_drops_cheat"
    txt_rel = f"EDF5_Weapon_Drops/cheats/{CHEAT_BID}.txt"
    txt_path = os.path.join(out_dir, txt_rel)
    os.makedirs(os.path.dirname(txt_path), exist_ok=True)
    with open(txt_path, "w", encoding="utf-8", newline="\n") as f:
        f.write(cheat_txt)

    zip_path = "/home/chih/Workspace/git/games2/myedf/release/EDF41_EDF5_Drops_Eden_Cheat.zip"
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.write(txt_path, arcname=txt_rel)

    print(f"\nWrote:\n  {txt_path}\n  {zip_path} ({os.path.getsize(zip_path)} bytes)")


if __name__ == "__main__":
    main()
