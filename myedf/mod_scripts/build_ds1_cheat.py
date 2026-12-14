#!/usr/bin/env python3
"""Build Atmosphere/Eden toggleable cheat (.txt + .zip) for Dark Souls Remastered 1.0.3
(Title ID 01004AB00A260000, Build ID DF3766A2BB651A3E822828ABF10B6F7B).

Works directly on the UNMODIFIED DarkSouls1.0.3.xci with independent checkboxes:
  - [Natural HP Regen (~2%/sec)]
  - [Natural Spell Cast Regen (~12s)]
"""
import os
import struct
import zipfile
import capstone
import keystone

TITLE_ID = "01004AB00A260000"
CHEAT_BID = "DF3766A2BB651A3E"  # First 16 hex chars of Build ID
CAVE_VA = 0x137888              # Inside dead debug-print func 0x137888..0x137a0c (388B)
CAVE_MAX = 0x170                # Conservative 368B before 0x1379f8
HOOK_VA = 0x2F6FB0              # PlayerIns::Update -> bl #0x2c4f24 (ChrIns::Update)
ORIG_TARGET = 0x2C4F24
SETHP_VA = 0x2C482C
MAGIC_PARAM_VA = 0x5F45DC
WCM_GOT_PAGE = 0x2272000
WCM_GOT_OFF = 0x638
BSS_PAGE = 0x55E9000
BSS_CNT_OFF = 0xFF0             # 4-byte frame counter
BSS_HP_FLAG = 0xFF4             # 4-byte enable flag for HP regen
BSS_MP_FLAG = 0xFF8             # 4-byte enable flag for Spell Cast regen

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

    // 4. Increment frame counter in .bss (keep x23 = BSS_PAGE for flag checks)
    adrp x23, #{BSS_PAGE}
    ldr w22, [x23, #{BSS_CNT_OFF}]
    add w22, w22, #1
    str w22, [x23, #{BSS_CNT_OFF}]

    // 5. Natural HP recovery (if flag [0x55e9ff4] != 0): every 10 frames (~3x/sec), heal max(1, maxHp/150)
    ldr w8, [x23, #{BSS_HP_FLAG}]
    cbz w8, check_magic
    mov w9, #10
    udiv w10, w22, w9
    msub w10, w10, w9, w22
    cbnz w10, check_magic
    cmp w19, w20
    b.ge check_magic
    mov w9, #150
    sdiv w10, w20, w9
    cmp w10, #1
    csinc w10, w10, wzr, gt
    add w1, w19, w10
    cmp w1, w20
    csel w1, w20, w1, gt
    mov x0, x21
    bl #{SETHP_VA}

check_magic:
    // 6. Natural Spell Cast ("MP") recovery (if flag [0x55e9ff8] != 0): every 360 frames (~12s)
    ldr w8, [x23, #{BSS_MP_FLAG}]
    cbz w8, done
    mov w9, #360
    udiv w10, w22, w9
    msub w10, w10, w9, w22
    cbnz w10, done

    // Get PlayerGameData* via PlayerIns vtable[+0x168] -> EquipMagicData* at +0x440
    ldr x8, [x21]
    ldr x8, [x8, #0x168]
    mov x0, x21
    blr x8
    cbz x0, done
    ldr x22, [x0, #0x440]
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
    add w9, w8, w8, lsl #1   // maxCasts = raw * 3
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
    return 0x94000000 | ((diff >> 2) & 0x03FFFFFF)


def main():
    # Verify original instruction at HOOK_VA in main.dec.bin
    with open("/home/chih/Workspace/git/games2/myedf/work/ds1_exefs/main.dec.bin", "rb") as f:
        f.seek(HOOK_VA)
        orig_word = struct.unpack("<I", f.read(4))[0]
    expected_orig = encode_bl(HOOK_VA, ORIG_TARGET)
    assert orig_word == expected_orig, f"Mismatch at {hex(HOOK_VA)}: {hex(orig_word)} != {hex(expected_orig)}"

    ks = keystone.Ks(keystone.KS_ARCH_ARM64, keystone.KS_MODE_LITTLE_ENDIAN)
    enc, cnt = ks.asm(ASM, CAVE_VA)
    cave_bytes = bytes(enc)
    print(f"Assembled {cnt} instructions ({len(cave_bytes)}/{CAVE_MAX} bytes) at {CAVE_VA:#x}..{CAVE_VA + len(cave_bytes):#x}")
    assert len(cave_bytes) <= CAVE_MAX, f"Code cave overflow: {len(cave_bytes)} > {CAVE_MAX}"

    md = capstone.Cs(capstone.CS_ARCH_ARM64, capstone.CS_MODE_ARM)
    for ins in md.disasm(cave_bytes, CAVE_VA):
        print(f"  {ins.address:#x}: {ins.mnemonic:8s} {ins.op_str}")

    hook_word = encode_bl(HOOK_VA, CAVE_VA)
    h_ins = next(md.disasm(struct.pack("<I", hook_word), HOOK_VA))
    print(f"Hook {HOOK_VA:#x}: {h_ins.mnemonic} {h_ins.op_str} (orig={orig_word:#010x} -> new={hook_word:#010x})")

    # Build Atmosphere / Eden cheat .txt
    # Master code installs cave + hook ONCE (guarded by `14050000`: if [main+HOOK_VA] == orig_word)
    # so there is zero repeated .text writing / JIT invalidation on subsequent ticks!
    lines = []
    lines.append("{DS1 Natural Regen Master Code}")
    lines.append(f"14050000 {HOOK_VA:08X} {orig_word:08X}")
    for off in range(0, len(cave_bytes), 4):
        word = struct.unpack_from("<I", cave_bytes, off)[0]
        lines.append(f"04000000 {CAVE_VA + off:08X} {word:08X}")
    lines.append(f"04000000 {HOOK_VA:08X} {hook_word:08X}")
    lines.append("20000000")
    lines.append("")
    lines.append("[Natural HP Regen (~2%/sec)]")
    lines.append(f"04000000 {BSS_PAGE + BSS_HP_FLAG:08X} 00000001")
    lines.append("")
    lines.append("[Natural Spell Cast Regen (~12s)]")
    lines.append(f"04000000 {BSS_PAGE + BSS_MP_FLAG:08X} 00000001")
    lines.append("")

    cheat_txt = "\n".join(lines)

    # Write standalone folder and zip with Eden/Atmosphere structure
    out_dir = "/home/chih/Workspace/git/games2/myedf/release/ds1_natural_regen_cheat"
    txt_rel = f"DS1_Natural_Regen/cheats/{CHEAT_BID}.txt"
    txt_path = os.path.join(out_dir, txt_rel)
    os.makedirs(os.path.dirname(txt_path), exist_ok=True)
    with open(txt_path, "w", encoding="utf-8", newline="\n") as f:
        f.write(cheat_txt)

    zip_path = "/home/chih/Workspace/git/games2/myedf/release/DS1_Natural_Regen_Eden_Cheat.zip"
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.write(txt_path, arcname=txt_rel)

    print(f"\nWrote:\n  {txt_path}\n  {zip_path} ({os.path.getsize(zip_path)} bytes)")


if __name__ == "__main__":
    main()
