#!/usr/bin/env python3
"""Build Dark Souls Remastered 1.0.3 (Switch 01004AB00A260000) ExeFS IPS32 patch:
Natural HP recovery (~2% MaxHP/sec) + Natural Spell Cast ("MP") recharge
(+max(1, maxCasts/15) per attuned slot every 12 seconds).
"""
import os
import struct
import capstone
import keystone

BUILD_ID = "DF3766A2BB651A3E822828ABF10B6F7B"
TITLE_ID = "01004AB00A260000"
CAVE_VA = 0x137888          # 0x170 (368) bytes inside dead debug-print func 0x137888..0x1379f8
CAVE_MAX = 0x170
HOOK_VA = 0x2F6FB0          # inside PlayerIns::Update, calls ChrIns::Update(PlayerIns*, dt)
ORIG_TARGET = 0x2C4F24      # original bl target at 0x2f6fb0 (ChrIns::Update)
SETHP_VA = 0x2C482C         # ChrIns::SetHp(ChrIns *x0, int32_t w1)
MAGIC_PARAM_VA = 0x5F45DC   # GetMagicParam(&out, magicId)
WCM_GOT_PAGE = 0x2272000    # WorldChrManImp GOT ptr at 0x2272638
WCM_GOT_OFF = 0x638
BSS_PAGE = 0x55E9000        # 4-byte frame counter at end of .bss (0x55e9ff0)
BSS_OFF = 0xFF0

ASM = f"""
    sub sp, sp, #0x60
    stp x29, x30, [sp, #0x20]
    add x29, sp, #0x20
    stp x19, x20, [sp, #0x30]
    stp x21, x22, [sp, #0x40]
    str x23, [sp, #0x50]

    // 1. Save PlayerIns* (x0) and call original ChrIns::Update(PlayerIns*, dt)
    mov x21, x0
    bl #{ORIG_TARGET}

    // 2. Verify x21 == local PlayerIns ([*WorldChrManImp + 0x60])
    adrp x8, #{WCM_GOT_PAGE}
    ldr x8, [x8, #{WCM_GOT_OFF}]
    cbz x8, done
    ldr x8, [x8]
    cbz x8, done
    ldr x8, [x8, #0x60]
    cmp x8, x21
    b.ne done

    // 3. Only regenerate while alive (hp > 0)
    ldr w19, [x21, #0x388]   // hp
    cmp w19, #0
    b.le done
    ldr w20, [x21, #0x38c]   // maxHp

    // 4. Increment frame counter in .bss
    adrp x8, #{BSS_PAGE}
    ldr w22, [x8, #{BSS_OFF}]
    add w22, w22, #1
    str w22, [x8, #{BSS_OFF}]

    // 5. Natural HP recovery: every 10 frames (3x/sec @ 30fps), heal max(1, maxHp/150) (~2%/sec)
    mov w9, #10
    udiv w10, w22, w9
    msub w10, w10, w9, w22
    cbnz w10, check_magic
    cmp w19, w20
    b.ge check_magic
    mov w9, #150
    sdiv w10, w20, w9
    cmp w10, #1
    csinc w10, w10, wzr, gt  // max(1, maxHp / 150)
    add w1, w19, w10
    cmp w1, w20
    csel w1, w20, w1, gt
    mov x0, x21
    bl #{SETHP_VA}

check_magic:
    // 6. Natural Spell Cast ("MP") recovery: every 360 frames (~12s @ 30fps)
    mov w9, #360
    udiv w10, w22, w9
    msub w10, w10, w9, w22
    cbnz w10, done

    // Get PlayerGameData* via PlayerIns vtable[+0x168] (or [x21 + 0x510])
    ldr x8, [x21]
    ldr x8, [x8, #0x168]
    mov x0, x21
    blr x8
    cbz x0, done
    ldr x22, [x0, #0x440]    // EquipMagicData*
    cbz x22, done

    // Loop over 12 attuned spell slots (byte offset 0x00..0x58 step 8)
    mov x23, #0
magic_loop:
    add x19, x22, x23
    ldr w1, [x19, #0x18]     // magicId
    cmp w1, #0
    b.lt magic_next
    mov w8, #-1
    str w8, [sp]
    str xzr, [sp, #8]
    mov x0, sp
    bl #{MAGIC_PARAM_VA}
    ldr x8, [sp, #8]
    cbz x8, magic_next
    ldrsh w8, [x8, #0x18]    // MagicParam.maxQuantity (raw)
    cmp w8, #0
    b.le magic_next
    add w9, w8, w8, lsl #1   // maxCasts = raw * 3 (exact match to 0x25a230)
    ldr w10, [x19, #0x1c]    // curCasts
    cmp w10, #0
    b.lt magic_next
    cmp w10, w9
    b.ge magic_next
    mov w11, #15
    sdiv w12, w9, w11
    cmp w12, #1
    csinc w12, w12, wzr, gt  // inc = max(1, maxCasts / 15)
    add w10, w10, w12
    cmp w10, w9
    csel w10, w9, w10, gt
    str w10, [x19, #0x1c]

magic_next:
    add x23, x23, #8
    cmp x23, #0x60
    b.ne magic_loop

done:
    ldr x23, [sp, #0x50]
    ldp x21, x22, [sp, #0x40]
    ldp x19, x20, [sp, #0x30]
    ldp x29, x30, [sp, #0x20]
    add sp, sp, #0x60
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
            off = va + 0x100
            f.write(struct.pack(">IH", off, len(data)))
            f.write(data)
        f.write(b"EEOF")


def main():
    ks = keystone.Ks(keystone.KS_ARCH_ARM64, keystone.KS_MODE_LITTLE_ENDIAN)
    enc, cnt = ks.asm(ASM, CAVE_VA)
    cave_bytes = bytes(enc)
    print(f"Assembled {cnt} instructions ({len(cave_bytes)}/{CAVE_MAX} bytes) at {CAVE_VA:#x}..{CAVE_VA + len(cave_bytes):#x}")
    assert len(cave_bytes) <= CAVE_MAX, f"Code cave overflow: {len(cave_bytes)} > {CAVE_MAX}"

    md = capstone.Cs(capstone.CS_ARCH_ARM64, capstone.CS_MODE_ARM)
    for ins in md.disasm(cave_bytes, CAVE_VA):
        print(f"  {ins.address:#x}: {ins.mnemonic} {ins.op_str}")

    h = encode_bl(HOOK_VA, CAVE_VA)
    ins = next(md.disasm(h, HOOK_VA))
    print(f"Hook {HOOK_VA:#x}: {ins.mnemonic} {ins.op_str}")

    patches = [
        (HOOK_VA, h),
        (CAVE_VA, cave_bytes),
    ]

    out1 = f"/home/chih/Workspace/git/games2/myedf/release/ds1_natural_regen/atmosphere/exefs_patches/DS1_Natural_Regen/{BUILD_ID}.ips"
    out2 = f"/home/chih/Workspace/git/games2/myedf/release/ds1_natural_regen/eden_load/{TITLE_ID}/DS1_Natural_Regen/exefs/{BUILD_ID}.ips"
    write_ips32(out1, patches)
    write_ips32(out2, patches)
    print(f"\nWrote:\n  {out1}\n  {out2}")


if __name__ == "__main__":
    main()
