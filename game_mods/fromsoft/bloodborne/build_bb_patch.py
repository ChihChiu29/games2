#!/usr/bin/env python3
"""Build Bloodborne (PS4 CUSA03173 v1.09 / Lantern Engine / shadPS4) QoL Mod (v1.4):
  - Natural HP Regen (~2% MaxHP/sec @ 60fps)
  - 2x Blood Echoes from enemies & bosses
  - +100 Discovery (ItemLot drop roller + Status screen display)

Verified against bloodborne_eboot.bin (unencrypted SELF, SEG[1] off=0x28eb0, VA=0x0):
  - Hook 1 VA      = 0x18CA33F (ChrIns::Update -> call 0x1A572E0 SprjChrDataModule::Update, 5B)
  - Cave 1 VA      = 0x01B2FF0 (HP regen, gated by r14 == WorldChrMan->PlayerIns, inside 576B zero-ref 0x1B2FF0..0x1B3230)
  - Hook 2 VA      = 0x18FC66B (PlayerIns::AddSoul applyRate==true path -> call Cave 2, 2x xmm2)
  - Cave 2 VA      = 0x01B30C0 (10B: vaddss xmm2, xmm2, xmm2; vmovss [rbp-0x14], xmm2; ret)
  - Hook 3 VA      = 0x158191B (CalcItemDiscoveryRate ItemLot tail -> jmp Cave 3, +1.0f)
  - Cave 3 VA      = 0x01B30E0 (21B: vaddss xmm0, xmm1, xmm0; +1.0f @ 0x4926AC0; vmaxss >= 0; ret)
  - Hook 4 VA      = 0x1581A1B (CalcItemDiscoveryUI Status display -> jmp Cave 4 -> jmp 0x1581A27, frameless)
  - Cave 4 VA      = 0x01B3110 (25B: vaddss xmm0, xmm1, xmm0; +1.0f @ 0x4926AC0; *100.0f @ 0x4926B10; jmp 0x1581A27)
  - WorldChrMan VA = 0x553E878 -> +0x60 = PlayerIns* -> +0x3B0 = ModuleBag* -> +0x20 = SprjChrDataModule*
  - DataModule     = +0xF8 (HP), +0xFC (MaxHP)
  - ChrIns::SetHp  = 0x18BCD40 (rdi=PlayerIns*, esi=newHp)
  - BSS counter VA = 0x53E5B3C (4-byte counter in PH[1] .got.plt->.bss 16B alignment gap, strictly < 0x56D30F4)
"""
import os
import struct
import capstone
import keystone

EBOOT_SEG1_OFF = 0x28EB0
HOOK_VA        = 0x18CA33F
ORIG_TARGET    = 0x1A572E0                   # SprjChrDataModule::Update(rdi)
CAVE_VA        = 0x01B2FF0
CAVE_MAX       = 0xD0                        # 208 bytes (0x1B2FF0..0x1B30BF)

SOUL_HOOK_VA   = 0x18FC66B
SOUL_ORIG_HEX  = "c5fa1155ec"                # vmovss dword ptr [rbp - 0x14], xmm2 (5B)
SOUL_CAVE_VA   = 0x01B30C0
SOUL_CAVE_MAX  = 0x20                        # 32 bytes (0x1B30C0..0x1B30DF)

DISC1_HOOK_VA  = 0x158191B
DISC1_ORIG_HEX = "c5f258c0c5f057c9c5fa5fc1c3" # vaddss; vxorps; vmaxss; ret (13B)
DISC1_CAVE_VA  = 0x01B30E0
DISC1_CAVE_MAX = 0x30                        # 48 bytes (0x1B30E0..0x1B310F)

DISC2_HOOK_VA  = 0x1581A1B
DISC2_ORIG_HEX = "c5f258c0c5fa590de9503a03"  # vaddss xmm0,xmm1,xmm0; vmulss xmm1,xmm0,[100.0f] (12B)
DISC2_RET_VA   = 0x1581A27
DISC2_CAVE_VA  = 0x01B3110
DISC2_CAVE_MAX = 0x30                        # 48 bytes (0x1B3110..0x1B313F, well inside 0x1B3230)

RODATA_ONE_VA  = 0x4926AC0                   # immutable 1.0f in .rodata
RODATA_100_VA  = 0x4926B10                   # immutable 100.0f in .rodata

WCM_VA         = 0x553E878
SETHP_VA       = 0x18BCD40
BSS_CNT_VA     = 0x53E5B3C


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
            push rbx
            call {ORIG_TARGET}

            mov rax, qword ptr [rip + {wcm_disp}]
            test rax, rax
            jz done
            mov rbx, qword ptr [rax + 0x60]
            test rbx, rbx
            jz done
            cmp r14, rbx
            jne done
            mov rcx, qword ptr [rbx + 0x3b0]
            test rcx, rcx
            jz done
            mov rcx, qword ptr [rcx + 0x20]
            test rcx, rcx
            jz done

            mov eax, dword ptr [rcx + 0xf8]
            test eax, eax
            jle done

            lea r8, [rip + {bss_disp}]
            mov r9d, dword ptr [r8]
            inc r9d
            cmp r9d, 20
            jb store_cnt
            xor r9d, r9d
            mov dword ptr [r8], r9d

            mov edx, dword ptr [rcx + 0xfc]
            cmp eax, edx
            jge done

            mov r10d, eax
            mov r11d, edx
            mov eax, edx
            cdq
            mov ecx, 150
            idiv ecx
            test eax, eax
            jg has_heal
            mov eax, 1
        has_heal:
            add eax, r10d
            cmp eax, r11d
            cmovg eax, r11d

            mov rdi, rbx
            mov esi, eax
            call {SETHP_VA}
            jmp done

        store_cnt:
            mov dword ptr [r8], r9d

        done:
            pop rbx
            ret
        """

    enc0, _ = ks.asm(build_asm(0x11111111, 0x22222222), CAVE_VA)
    b0 = bytes(enc0)
    wcm_ins_end = next(i.address + i.size for i in md.disasm(b0, CAVE_VA) if "0x11111111" in i.op_str)
    bss_ins_end = next(i.address + i.size for i in md.disasm(b0, CAVE_VA) if "0x22222222" in i.op_str)

    enc, cnt = ks.asm(build_asm(WCM_VA - wcm_ins_end, BSS_CNT_VA - bss_ins_end), CAVE_VA)
    cave_bytes = bytes(enc)
    assert len(cave_bytes) <= CAVE_MAX, f"Cave 1 overflow: {len(cave_bytes)} > {CAVE_MAX}"

    # Cave 2: 2x Blood Echoes (double xmm2 before storing [rbp - 0x14])
    soul_enc, soul_cnt = ks.asm("""
        vaddss xmm2, xmm2, xmm2
        vmovss dword ptr [rbp - 0x14], xmm2
        ret
    """, SOUL_CAVE_VA)
    soul_cave_bytes = bytes(soul_enc)
    assert len(soul_cave_bytes) <= SOUL_CAVE_MAX, f"Cave 2 overflow: {len(soul_cave_bytes)} > {SOUL_CAVE_MAX}"

    # Cave 3: +100 Discovery (ItemLot drop roller: +1.0f)
    def build_disc1(one_disp):
        return f"""
            vaddss xmm0, xmm1, xmm0
            vaddss xmm0, xmm0, dword ptr [rip + {one_disp}]
            vxorps xmm1, xmm1, xmm1
            vmaxss xmm0, xmm0, xmm1
            ret
        """
    d1_0, _ = ks.asm(build_disc1(0x11111111), DISC1_CAVE_VA)
    d1_one_end = next(i.address + i.size for i in md.disasm(bytes(d1_0), DISC1_CAVE_VA) if "0x11111111" in i.op_str)
    d1_enc, d1_cnt = ks.asm(build_disc1(RODATA_ONE_VA - d1_one_end), DISC1_CAVE_VA)
    disc1_cave_bytes = bytes(d1_enc)
    assert len(disc1_cave_bytes) <= DISC1_CAVE_MAX, f"Cave 3 overflow: {len(disc1_cave_bytes)} > {DISC1_CAVE_MAX}"

    # Cave 4: +100 Discovery (Status UI display: frameless jmp -> +1.0f -> *100.0f -> jmp 0x1581A27)
    def build_disc2(one_disp, hun_disp):
        return f"""
            vaddss xmm0, xmm1, xmm0
            vaddss xmm0, xmm0, dword ptr [rip + {one_disp}]
            vmulss xmm1, xmm0, dword ptr [rip + {hun_disp}]
            jmp {DISC2_RET_VA}
        """
    d2_0, _ = ks.asm(build_disc2(0x11111111, 0x22222222), DISC2_CAVE_VA)
    d2_one_end = next(i.address + i.size for i in md.disasm(bytes(d2_0), DISC2_CAVE_VA) if "0x11111111" in i.op_str)
    d2_hun_end = next(i.address + i.size for i in md.disasm(bytes(d2_0), DISC2_CAVE_VA) if "0x22222222" in i.op_str)
    d2_enc, d2_cnt = ks.asm(build_disc2(RODATA_ONE_VA - d2_one_end, RODATA_100_VA - d2_hun_end), DISC2_CAVE_VA)
    disc2_cave_bytes = bytes(d2_enc)
    assert len(disc2_cave_bytes) <= DISC2_CAVE_MAX, f"Cave 4 overflow: {len(disc2_cave_bytes)} > {DISC2_CAVE_MAX}"

    orig_hook = encode_call_rel32(HOOK_VA, ORIG_TARGET)
    hook_bytes = encode_call_rel32(HOOK_VA, CAVE_VA)
    soul_hook_bytes = encode_call_rel32(SOUL_HOOK_VA, SOUL_CAVE_VA)
    disc1_orig = bytes.fromhex(DISC1_ORIG_HEX)
    disc1_hook_bytes = encode_jmp_rel32(DISC1_HOOK_VA, DISC1_CAVE_VA) + b"\x90" * (len(disc1_orig) - 5)
    disc2_orig = bytes.fromhex(DISC2_ORIG_HEX)
    disc2_hook_bytes = encode_jmp_rel32(DISC2_HOOK_VA, DISC2_CAVE_VA) + b"\x90" * (len(disc2_orig) - 5)

    assert len(hook_bytes) == 5
    assert len(soul_hook_bytes) == 5
    assert len(disc1_hook_bytes) == len(disc1_orig)
    assert len(disc2_hook_bytes) == len(disc2_orig)

    print(f"Cave 1 (HP Regen): {cnt} ins ({len(cave_bytes)}/{CAVE_MAX}B) at {CAVE_VA:#x}")
    print(f"Cave 2 (2x Echoes): {soul_cnt} ins ({len(soul_cave_bytes)}/{SOUL_CAVE_MAX}B) at {SOUL_CAVE_VA:#x}")
    print(f"Cave 3 (+100 Disc ItemLot): {d1_cnt} ins ({len(disc1_cave_bytes)}/{DISC1_CAVE_MAX}B) at {DISC1_CAVE_VA:#x}")
    print(f"Cave 4 (+100 Disc UI): {d2_cnt} ins ({len(disc2_cave_bytes)}/{DISC2_CAVE_MAX}B) at {DISC2_CAVE_VA:#x}")

    eboot_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "bloodborne_eboot.bin")
    if os.path.exists(eboot_path):
        with open(eboot_path, "rb") as f:
            for name, va, expected in [
                ("Hook 1", HOOK_VA, orig_hook),
                ("Hook 2", SOUL_HOOK_VA, bytes.fromhex(SOUL_ORIG_HEX)),
                ("Hook 3", DISC1_HOOK_VA, disc1_orig),
                ("Hook 4", DISC2_HOOK_VA, disc2_orig),
            ]:
                f.seek(EBOOT_SEG1_OFF + va)
                got = f.read(len(expected))
                assert got == expected, f"{name} @ {va:#x} mismatch: {got.hex()} != {expected.hex()}"
        print("Verified original bytes for all 4 hooks in bloodborne_eboot.bin!")

    out_dir = os.path.dirname(os.path.abspath(__file__))
    patcher_path = os.path.join(out_dir, "patch_bloodborne_eboot.py")
    patcher_code = f'''#!/usr/bin/env python3
"""Patch Bloodborne (CUSA03173 v1.09) eboot.bin with:
  - Natural HP Regen (~2% MaxHP/sec @ 60fps)
  - 2x Blood Echoes from enemies & bosses
  - +100 Discovery (ItemLot drops + Status screen)

Usage:
    python patch_bloodborne_eboot.py /path/to/eboot.bin
    python patch_bloodborne_eboot.py --restore /path/to/eboot.bin
"""
import os
import shutil
import sys

SEG1_OFF = {EBOOT_SEG1_OFF:#x}

PATCHES = [
    ("HP Regen",        {HOOK_VA:#x}, bytes.fromhex("{orig_hook.hex()}"), bytes.fromhex("{hook_bytes.hex()}"), {CAVE_VA:#x}, bytes.fromhex("{cave_bytes.hex()}")),
    ("2x Blood Echoes", {SOUL_HOOK_VA:#x}, bytes.fromhex("{SOUL_ORIG_HEX}"), bytes.fromhex("{soul_hook_bytes.hex()}"), {SOUL_CAVE_VA:#x}, bytes.fromhex("{soul_cave_bytes.hex()}")),
    ("+100 Disc Drop",  {DISC1_HOOK_VA:#x}, bytes.fromhex("{DISC1_ORIG_HEX}"), bytes.fromhex("{disc1_hook_bytes.hex()}"), {DISC1_CAVE_VA:#x}, bytes.fromhex("{disc1_cave_bytes.hex()}")),
    ("+100 Disc UI",    {DISC2_HOOK_VA:#x}, bytes.fromhex("{DISC2_ORIG_HEX}"), bytes.fromhex("{disc2_hook_bytes.hex()}"), {DISC2_CAVE_VA:#x}, bytes.fromhex("{disc2_cave_bytes.hex()}")),
]


def main():
    args = sys.argv[1:]
    restore = False
    if args and args[0] == "--restore":
        restore = True
        args = args[1:]
    if len(args) != 1:
        print("Usage: python patch_bloodborne_eboot.py [--restore] <path_to_eboot.bin>")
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
        already = 0
        orig_cnt = 0
        for name, hook_va, orig_h, new_h, _, _ in PATCHES:
            f.seek(SEG1_OFF + hook_va)
            cur = f.read(len(orig_h))
            if cur == new_h:
                already += 1
            elif cur == orig_h:
                orig_cnt += 1
            else:
                print(f"ERROR: Unexpected bytes at {{name}} hook {{hook_va:#x}}: {{cur.hex()}} (expected {{orig_h.hex()}})")
                sys.exit(1)

        if already == len(PATCHES):
            caves_match = True
            for _, _, _, _, cave_va, cave_data in PATCHES:
                f.seek(SEG1_OFF + cave_va)
                if f.read(len(cave_data)) != cave_data:
                    caves_match = False
                    break
            if caves_match:
                print("Already patched!")
                return
            for _, _, _, _, cave_va, cave_data in PATCHES:
                f.seek(SEG1_OFF + cave_va)
                f.write(cave_data)
            print("Updated cave instructions in already-hooked eboot.bin!")
            return

        if orig_cnt != len(PATCHES):
            print("ERROR: Partially patched eboot.bin detected! Run --restore first before re-patching.")
            sys.exit(1)

        if not os.path.exists(bak):
            shutil.copy2(path, bak)
            print(f"Created backup: {{bak}}")

        for name, hook_va, _, new_h, cave_va, cave_data in PATCHES:
            f.seek(SEG1_OFF + cave_va)
            f.write(cave_data)
            f.seek(SEG1_OFF + hook_va)
            f.write(new_h)

    print(f"Successfully patched {{path}} with Natural HP Regen + 2x Blood Echoes + +100 Discovery!")


if __name__ == "__main__":
    main()
'''
    with open(patcher_path, "w", encoding="utf-8", newline="\n") as f:
        f.write(patcher_code)
    os.chmod(patcher_path, 0o755)
    print(f"\nWrote: {patcher_path}")


if __name__ == "__main__":
    main()
