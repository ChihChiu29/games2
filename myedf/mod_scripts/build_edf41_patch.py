#!/usr/bin/env python3
"""Build EDF 4.1 (Switch 0100C7B013D18000) ExeFS IPS32 patch:
EDF5-style end-of-mission weapon drops (50% current class, 50% random other 3 classes).
"""
import os
import struct
import capstone
import keystone

BUILD_ID = "558DE7475453A1C9824936E9EE69E6121FFED5CE"
TITLE_ID = "0100C7B013D18000"
CAVE_VA = 0x3B21F4  # inside libcurl Curl_flush_cookies COOKIEJAR writer (0x3b21f4..0x3b2314, 288B)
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
    return struct.pack("<I", 0x94000000 | ((diff >> 2) & 0x03FFFFFF))


def write_ips32(path, patches):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "wb") as f:
        f.write(b"IPS32")
        for va, data in sorted(patches):
            # Switch NSO IPS32 offsets include the 0x100-byte NSO header!
            off = va + 0x100
            f.write(struct.pack(">IH", off, len(data)))
            f.write(data)
        f.write(b"EEOF")


def main():
    ks = keystone.Ks(keystone.KS_ARCH_ARM64, keystone.KS_MODE_LITTLE_ENDIAN)
    enc, cnt = ks.asm(ASM, CAVE_VA)
    cave_bytes = bytes(enc)
    print(f"Assembled {cnt} instructions ({len(cave_bytes)} bytes) at {CAVE_VA:#x}..{CAVE_VA + len(cave_bytes):#x}")

    md = capstone.Cs(capstone.CS_ARCH_ARM64, capstone.CS_MODE_ARM)
    for ins in md.disasm(cave_bytes, CAVE_VA):
        print(f"  {ins.address:#x}: {ins.mnemonic} {ins.op_str}")

    h1 = encode_bl(HOOK1_VA, CAVE_VA)
    h2 = encode_bl(HOOK2_VA, CAVE_VA)
    h3 = encode_bl(HOOK3_VA, CAVE_VA)
    for va, b in [(HOOK1_VA, h1), (HOOK2_VA, h2), (HOOK3_VA, h3)]:
        ins = next(md.disasm(b, va))
        print(f"Hook {va:#x}: {ins.mnemonic} {ins.op_str}")

    patches = [
        (HOOK1_VA, h1),
        (HOOK2_VA, h2),
        (HOOK3_VA, h3),
        (CAVE_VA, cave_bytes),
    ]

    # Output both Atmosphere/Eden mod folder layout and standalone IPS
    out1 = f"/home/chih/Workspace/git/games2/myedf/release/edf41_edf5_drops/atmosphere/exefs_patches/EDF41_EDF5_Drops/{BUILD_ID}.ips"
    out2 = f"/home/chih/Workspace/git/games2/myedf/release/edf41_edf5_drops/eden_load/{TITLE_ID}/EDF5_Weapon_Drops/exefs/{BUILD_ID}.ips"
    write_ips32(out1, patches)
    write_ips32(out2, patches)
    print(f"\nWrote:\n  {out1}\n  {out2}")


if __name__ == "__main__":
    main()
