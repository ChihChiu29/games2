#!/usr/bin/env python3
"""Build Demon's Souls (PS5 Remake / KytyPS5) Natural HP & MP Regen + 2x Soul Drops + +100 Item Discovery patch (v1.8).

Verified against demon_eboot.bin (unencrypted PS5 SELF, SEG[1] off=0xFE50, VA=0x0):
  - Hook 1 VA      = 0x374EE6 (inside PlayerIns::Update -> call 0x325FF0 ChrIns::UpdateStamina)
  - Cave 1 VA      = 0x0DC2C0 (205B HP+MP regen cave inside 560B truly zero-ref dead fn 0x0DC2C0..0x0DC4F0)
  - Hook 2 VA      = 0x37A8CB (inside PlayerIns::AddSoul -> call 0x3DDA40 GetSoulRate, enemy/boss drops only)
  - Cave 2 VA      = 0x0DC390 (18B soul-rate x2 cave right after Cave 1: vaddss xmm0, xmm0, xmm0)
  - Hook 3 VA      = 0x301926 (epilogue of CalcItemDiscoveryRate 0x3018A0 -> jmp 0x0DC3B0)
  - Cave 3 VA      = 0x0DC3B0 (15B +100 Item Discovery cave: vaddss xmm0, xmm0, [1.0f @ 0x237E124]; epilogue)
  - WorldChrMan VA = 0x27CF378 -> +0x258 = local PlayerIns*
  - PlayerIns      = +0x710 (HP), +0x718 (MaxHP), +0x71C (MP), +0x720 (MaxMP)
  - ChrIns::SetHp  = 0x325890 (rdi=PlayerIns*, esi=newHp)
  - ChrIns::SetMp  = 0x3259E0 (rdi=PlayerIns*, esi=newMp)
  - BSS counter VA = 0x278B650 (4-byte counter in PH[7] RW .data->.bss alignment gap 0x278B648..0x278B687)

Regen rate: every 20 frames (~3x/sec @ 60fps, ~1.5x/sec @ 30fps):
  - HP: heals max(1, maxHp / 150) (~2% MaxHP/sec @ 60fps) while hp > 0 && hp < maxHp
  - MP: heals max(1, maxMp / 150) (~2% MaxMP/sec @ 60fps) while hp > 0 && mp < maxMp
Soul drop rate:
  - 2x souls from enemy & boss kills (stacks multiplicatively with Ring of Avarice / Silver Bracelets;
    spending souls and bloodstain recovery are untouched).
Item discovery:
  - +1.0f (+100 Item Discovery) in CalcItemDiscoveryRate (0x3018A0), affecting both enemy ItemLot drops
    and the Status screen Item Discovery display without modifying the Luck stat.
"""
import os
import struct
import capstone
import keystone

EBOOT_SEG1_OFF = 0xFE50
HOOK_VA        = 0x374EE6
ORIG_TARGET    = 0x325FF0
CAVE_VA        = 0x0DC2C0
CAVE_MAX       = 0xD0                # 208 bytes for Cave 1 (0x0DC2C0..0x0DC38F)

SOUL_HOOK_VA   = 0x37A8CB
SOUL_ORIG_TGT  = 0x3DDA40
SOUL_CAVE_VA   = 0x0DC390
SOUL_CAVE_MAX  = 0x20                # 32 bytes for Cave 2 (0x0DC390..0x0DC3AF)

DROP_HOOK_VA   = 0x301926
DROP_ORIG_HEX  = "4883c4085b5dc3"    # add rsp, 8; pop rbx; pop rbp; ret (7B)
DROP_CAVE_VA   = 0x0DC3B0
DROP_CAVE_MAX  = 0x40                # 64 bytes for Cave 3 (0x0DC3B0..0x0DC3EF, well inside 0x0DC4F0)
RODATA_ONE_VA  = 0x237E124           # immutable 1.0f constant in .rodata (used by 0x30191e)
DROP_BONUS     = 100                 # +1.0f rate = +100 Item Discovery (~2x drop rate)

WCM_VA         = 0x27CF378
SETHP_VA       = 0x325890
SETMP_VA       = 0x3259E0
BSS_CNT_VA     = 0x278B650


def encode_call_rel32(src_va, dst_va):
    rel = dst_va - (src_va + 5)
    return b"\xe8" + struct.pack("<i", rel)


def encode_jmp_rel32(src_va, dst_va):
    rel = dst_va - (src_va + 5)
    return b"\xe9" + struct.pack("<i", rel)


def main():
    ks = keystone.Ks(keystone.KS_ARCH_X86, keystone.KS_MODE_64)
    md = capstone.Cs(capstone.CS_ARCH_X86, capstone.CS_MODE_64)

    def build_asm(wcm_disp, bss_disp):
        return f"""
            // 1. Call original ChrIns::UpdateStamina(rdi=PlayerIns*, xmm0=dt)
            //    Stack is 16B-aligned after push rbx. rbx holds PlayerIns* in caller.
            push rbx
            call {ORIG_TARGET}

            // 2. Only run on the local player (WorldChrMan->PlayerIns == rbx)
            mov rax, qword ptr [rip + {wcm_disp}]
            test rax, rax
            jz done
            cmp rbx, qword ptr [rax + 0x258]
            jne done

            // 3. Only regenerate while alive (hp > 0)
            mov eax, dword ptr [rbx + 0x710]
            test eax, eax
            jle done

            // 4. Increment frame counter in .bss; tick every 20 frames (~3x/sec @ 60fps)
            lea r8, [rip + {bss_disp}]
            mov r9d, dword ptr [r8]
            inc r9d
            cmp r9d, 20
            jb store_cnt
            xor r9d, r9d
            mov dword ptr [r8], r9d

            // 5. HP Regen: if (hp < maxHp) SetHp(rbx, min(maxHp, hp + max(1, maxHp / 150)))
            mov edx, dword ptr [rbx + 0x718]
            cmp eax, edx
            jge check_mp
            mov r10d, eax
            mov r11d, edx
            mov eax, edx
            cdq
            mov ecx, 150
            idiv ecx
            test eax, eax
            jg hp_has_heal
            mov eax, 1
        hp_has_heal:
            add eax, r10d
            cmp eax, r11d
            cmovg eax, r11d
            mov rdi, rbx
            mov esi, eax
            call {SETHP_VA}

        check_mp:
            // 6. MP Regen: if (maxMp > 0 && mp < maxMp) SetMp(rbx, min(maxMp, mp + max(1, maxMp / 150)))
            mov eax, dword ptr [rbx + 0x71c]
            mov edx, dword ptr [rbx + 0x720]
            test edx, edx
            jle done
            cmp eax, edx
            jge done
            mov r10d, eax
            mov r11d, edx
            mov eax, edx
            cdq
            mov ecx, 150
            idiv ecx
            test eax, eax
            jg mp_has_heal
            mov eax, 1
        mp_has_heal:
            add eax, r10d
            cmp eax, r11d
            cmovg eax, r11d
            mov rdi, rbx
            mov esi, eax
            call {SETMP_VA}
            jmp done

        store_cnt:
            mov dword ptr [r8], r9d

        done:
            pop rbx
            ret
        """

    enc0, _ = ks.asm(build_asm(0x11111111, 0x22222222), CAVE_VA)
    b0 = bytes(enc0)
    wcm_ins_end = None
    bss_ins_end = None
    for ins in md.disasm(b0, CAVE_VA):
        if "0x11111111" in ins.op_str:
            wcm_ins_end = ins.address + ins.size
        elif "0x22222222" in ins.op_str:
            bss_ins_end = ins.address + ins.size
    assert wcm_ins_end and bss_ins_end

    enc, cnt = ks.asm(build_asm(WCM_VA - wcm_ins_end, BSS_CNT_VA - bss_ins_end), CAVE_VA)
    cave_bytes = bytes(enc)
    assert len(cave_bytes) <= CAVE_MAX, f"Cave 1 overflow: {len(cave_bytes)} > {CAVE_MAX}"

    # Cave 2: 2x Soul Rate (GetSoulRate() * 2.0f)
    soul_asm = f"""
        sub rsp, 8
        call {SOUL_ORIG_TGT}
        vaddss xmm0, xmm0, xmm0
        add rsp, 8
        ret
    """
    soul_enc, soul_cnt = ks.asm(soul_asm, SOUL_CAVE_VA)
    soul_cave_bytes = bytes(soul_enc)
    assert len(soul_cave_bytes) <= SOUL_CAVE_MAX, f"Cave 2 overflow: {len(soul_cave_bytes)} > {SOUL_CAVE_MAX}"

    # Cave 3: +1.0f (+100 Item Discovery) in CalcItemDiscoveryRate (0x3018A0)
    def build_drop_asm(one_disp):
        return f"""
            vaddss xmm0, xmm0, dword ptr [rip + {one_disp}]
            add rsp, 8
            pop rbx
            pop rbp
            ret
        """

    denc0, _ = ks.asm(build_drop_asm(0x11111111), DROP_CAVE_VA)
    one_ins_end = None
    for ins in md.disasm(bytes(denc0), DROP_CAVE_VA):
        if "0x11111111" in ins.op_str:
            one_ins_end = ins.address + ins.size
    assert one_ins_end
    drop_enc, drop_cnt = ks.asm(build_drop_asm(RODATA_ONE_VA - one_ins_end), DROP_CAVE_VA)
    drop_cave_bytes = bytes(drop_enc)
    assert len(drop_cave_bytes) <= DROP_CAVE_MAX, f"Cave 3 overflow: {len(drop_cave_bytes)} > {DROP_CAVE_MAX}"

    orig_hook = encode_call_rel32(HOOK_VA, ORIG_TARGET)
    new_hook = encode_call_rel32(HOOK_VA, CAVE_VA)
    soul_orig_hook = encode_call_rel32(SOUL_HOOK_VA, SOUL_ORIG_TGT)
    soul_new_hook = encode_call_rel32(SOUL_HOOK_VA, SOUL_CAVE_VA)
    drop_orig_hook = bytes.fromhex(DROP_ORIG_HEX)
    drop_new_hook = encode_jmp_rel32(DROP_HOOK_VA, DROP_CAVE_VA) + (b"\x90" * (len(drop_orig_hook) - 5))

    print(f"Demon's Souls PS5 Cave 1 (HP+MP Regen): {cnt} ins ({len(cave_bytes)}/{CAVE_MAX}B) at {CAVE_VA:#x}")
    print(f"Hook 1 @ {HOOK_VA:#x}: {orig_hook.hex()} -> {new_hook.hex()}")
    print(f"Demon's Souls PS5 Cave 2 (2x Soul Rate): {soul_cnt} ins ({len(soul_cave_bytes)}/{SOUL_CAVE_MAX}B) at {SOUL_CAVE_VA:#x}")
    for ins in md.disasm(soul_cave_bytes, SOUL_CAVE_VA):
        print(f"  {ins.address:#x}: {ins.mnemonic:8s} {ins.op_str}")
    print(f"Hook 2 @ {SOUL_HOOK_VA:#x}: {soul_orig_hook.hex()} -> {soul_new_hook.hex()}")
    print(f"Demon's Souls PS5 Cave 3 (+{DROP_BONUS} Item Discovery): {drop_cnt} ins ({len(drop_cave_bytes)}/{DROP_CAVE_MAX}B) at {DROP_CAVE_VA:#x}")
    for ins in md.disasm(drop_cave_bytes, DROP_CAVE_VA):
        print(f"  {ins.address:#x}: {ins.mnemonic:8s} {ins.op_str}")
    print(f"Hook 3 @ {DROP_HOOK_VA:#x}: {drop_orig_hook.hex()} -> {drop_new_hook.hex()}")

    eboot_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "demon_eboot.bin")
    if os.path.exists(eboot_path):
        with open(eboot_path, "rb") as f:
            f.seek(EBOOT_SEG1_OFF + HOOK_VA)
            orig1 = f.read(len(orig_hook))
            f.seek(EBOOT_SEG1_OFF + SOUL_HOOK_VA)
            orig2 = f.read(len(soul_orig_hook))
            f.seek(EBOOT_SEG1_OFF + DROP_HOOK_VA)
            orig3 = f.read(len(drop_orig_hook))
        assert orig1 == orig_hook, f"Hook 1 mismatch: {orig1.hex()} != {orig_hook.hex()}"
        assert orig2 == soul_orig_hook, f"Hook 2 mismatch: {orig2.hex()} != {soul_orig_hook.hex()}"
        assert orig3 == drop_orig_hook, f"Hook 3 mismatch: {orig3.hex()} != {drop_orig_hook.hex()}"
        print("Verified original bytes for all 3 hooks in demon_eboot.bin!")

    out_dir = os.path.dirname(os.path.abspath(__file__))
    patcher_path = os.path.join(out_dir, "patch_demonsouls_eboot.py")
    patcher_code = f'''#!/usr/bin/env python3
"""Patch Demon's Souls (PS5 Remake / KytyPS5) eboot.bin with:
  - Natural HP & MP Regen (~2%/sec @ 60fps)
  - 2x Soul Drops from enemies & bosses
  - +100 Item Discovery (~2x drop rate)

Usage:
    python patch_demonsouls_eboot.py /path/to/eboot.bin
    python patch_demonsouls_eboot.py --restore /path/to/eboot.bin
"""
import os
import shutil
import sys

SEG1_OFF       = {EBOOT_SEG1_OFF:#x}
HOOK_VA        = {HOOK_VA:#x}
ORIG_HOOK      = bytes.fromhex("{orig_hook.hex()}")
NEW_HOOK       = bytes.fromhex("{new_hook.hex()}")
CAVE_VA        = {CAVE_VA:#x}
CAVE_DATA      = bytes.fromhex("{cave_bytes.hex()}")

SOUL_HOOK_VA   = {SOUL_HOOK_VA:#x}
SOUL_ORIG_HOOK = bytes.fromhex("{soul_orig_hook.hex()}")
SOUL_NEW_HOOK  = bytes.fromhex("{soul_new_hook.hex()}")
SOUL_CAVE_VA   = {SOUL_CAVE_VA:#x}
SOUL_CAVE_DATA = bytes.fromhex("{soul_cave_bytes.hex()}")

DROP_HOOK_VA   = {DROP_HOOK_VA:#x}
DROP_ORIG_HOOK = bytes.fromhex("{drop_orig_hook.hex()}")
DROP_NEW_HOOK  = bytes.fromhex("{drop_new_hook.hex()}")
DROP_CAVE_VA   = {DROP_CAVE_VA:#x}
DROP_CAVE_DATA = bytes.fromhex("{drop_cave_bytes.hex()}")


def main():
    args = sys.argv[1:]
    restore = False
    if args and args[0] == "--restore":
        restore = True
        args = args[1:]
    if len(args) != 1:
        print("Usage: python patch_demonsouls_eboot.py [--restore] <path_to_eboot.bin>")
        sys.exit(1)

    path = args[0]
    bak = path + ".bak"

    if restore:
        if not os.path.exists(bak):
            print(f"Backup not found: {{bak}}")
            sys.exit(1)
        shutil.copy2(bak, path)
        print(f"Restored {{path}} from {{bak}}")
        return

    with open(path, "r+b") as f:
        f.seek(SEG1_OFF + HOOK_VA)
        cur1 = f.read(len(ORIG_HOOK))
        f.seek(SEG1_OFF + SOUL_HOOK_VA)
        cur2 = f.read(len(SOUL_ORIG_HOOK))
        f.seek(SEG1_OFF + DROP_HOOK_VA)
        cur3 = f.read(len(DROP_ORIG_HOOK))

        if cur1 == NEW_HOOK and cur2 == SOUL_NEW_HOOK and cur3 == DROP_NEW_HOOK:
            f.seek(SEG1_OFF + CAVE_VA)
            c1 = f.read(len(CAVE_DATA))
            f.seek(SEG1_OFF + SOUL_CAVE_VA)
            c2 = f.read(len(SOUL_CAVE_DATA))
            f.seek(SEG1_OFF + DROP_CAVE_VA)
            c3 = f.read(len(DROP_CAVE_DATA))
            if c1 == CAVE_DATA and c2 == SOUL_CAVE_DATA and c3 == DROP_CAVE_DATA:
                print("Already patched!")
                return
            f.seek(SEG1_OFF + CAVE_VA)
            f.write(CAVE_DATA)
            f.seek(SEG1_OFF + SOUL_CAVE_VA)
            f.write(SOUL_CAVE_DATA)
            f.seek(SEG1_OFF + DROP_CAVE_VA)
            f.write(DROP_CAVE_DATA)
            print("Updated cave instructions in already-hooked eboot.bin!")
            return
        if cur1 != ORIG_HOOK:
            print(f"ERROR: Unexpected bytes at hook 1 {{HOOK_VA:#x}}: {{cur1.hex()}} (expected {{ORIG_HOOK.hex()}})")
            sys.exit(1)
        if cur2 != SOUL_ORIG_HOOK:
            print(f"ERROR: Unexpected bytes at hook 2 {{SOUL_HOOK_VA:#x}}: {{cur2.hex()}} (expected {{SOUL_ORIG_HOOK.hex()}})")
            sys.exit(1)
        if cur3 != DROP_ORIG_HOOK:
            print(f"ERROR: Unexpected bytes at hook 3 {{DROP_HOOK_VA:#x}}: {{cur3.hex()}} (expected {{DROP_ORIG_HOOK.hex()}})")
            sys.exit(1)

        if not os.path.exists(bak):
            shutil.copy2(path, bak)
            print(f"Created backup: {{bak}}")

        f.seek(SEG1_OFF + CAVE_VA)
        f.write(CAVE_DATA)
        f.seek(SEG1_OFF + HOOK_VA)
        f.write(NEW_HOOK)

        f.seek(SEG1_OFF + SOUL_CAVE_VA)
        f.write(SOUL_CAVE_DATA)
        f.seek(SEG1_OFF + SOUL_HOOK_VA)
        f.write(SOUL_NEW_HOOK)

        f.seek(SEG1_OFF + DROP_CAVE_VA)
        f.write(DROP_CAVE_DATA)
        f.seek(SEG1_OFF + DROP_HOOK_VA)
        f.write(DROP_NEW_HOOK)

    print(f"Successfully patched {{path}} with Natural HP & MP Regen + 2x Soul Drops + +100 Item Discovery!")


if __name__ == "__main__":
    main()
'''
    with open(patcher_path, "w", encoding="utf-8", newline="\n") as f:
        f.write(patcher_code)
    os.chmod(patcher_path, 0o755)
    print(f"\nWrote: {patcher_path}")


if __name__ == "__main__":
    main()
