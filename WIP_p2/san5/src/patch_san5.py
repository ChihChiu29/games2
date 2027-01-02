#!/usr/bin/env python3
"""
San5 (Romance of the Three Kingdoms V PK - DOS Chinese) Binary Patcher

Patches MAIN.EXE with two clean, modular gameplay enhancements:
1. Simplified Officer-Driven Auto-Domestic Affairs (ovl 11 + resident 0x0e402):
   - Hooks monthly_city_growth (0x7f338 in ovl 11), which runs every month for
     EVERY owned city (both Player and AI).
   - Walks the city's active officers:
     * Up to 4 officers assigned to Domestic duty (内政担当, officer[+0x16] & 0x04)
       automatically develop the city each month at 100% power.
     * If a city has 0 Domestic-assigned officers, the single stationed officer
       with the highest (Int + Pol + Cha) automatically develops at 50% power so
       newly captured or unassigned cities never stall.
   - Attribute-Driven Activity + Controlled Monthly Randomness (same for Player & AI):
     * Each working officer's highest attribute determines their primary specialty:
         Pol -> Commerce (商业, stat 2)
         Int -> Flood Control (治水, stat 3)
         Cha -> Farming (开发, stat 4) [or People's Loyalty (民忠, stat 1) if < 92]
         War -> City Defense (防御, stat 5)
     * 70% of the time the officer works on their primary attribute-matched task;
       30% of the time they roll a random domestic task (1..5), wrapping to an
       unmaxed stat if the selected stat is already at city max.
     * Gain scales directly with the officer's corresponding attribute plus a
       random monthly roll, clamped via the game's native add_city_stat (1501:92d6).
     * Officers working on non-economy stats (Order/Flood/Defense) also provide a
       small trickle to Commerce/Farming so cities steadily grow.
   - Disables AI's redundant old manual domestic command (0x0e402 in seg 061b) so
     AI uses the exact same officer-driven monthly development and spends its
     command points on Politics, Diplomacy, Personnel, and War.

2. Random Assignment Map - Scenario 12 "184年 1月 RANDOM MAP" (ovl 5):
   - Unlocks the built-in 300-officer, 14-ruler Scenario 12 in the New Game menu
     (0x6ac18 & 0x6a938), keeping all 11 original scenarios untouched.
   - Hooks load_scenario (0x6aaa5) right after set_scenario_num (1501:5646),
     before the game's post-load ruler/officer initializers:
     * Seeds a 16-bit xorshift PRNG from BIOS tick counter 0040:006C so every
       new game produces a completely different map.
     * Fisher-Yates shuffles all 47 cities and assigns 14 distinct random capital
       cities to the 14 active rulers, with randomized starting Gold, Food, and
       city stats clamped to 25%..75% of each city's true max.
     * Shuffles all 286 non-leader officers and deals 8 random historical officers
       to each ruler (9 total including ruler) with balanced ready-to-play duties
       (2 Domestic, 1 Personnel, 1 Diplomacy, 4 Military), loyalty, and troops.
     * Scatters the remaining 174 officers as Free (在野) across all 47 cities.
     * Rebuilds every city's active (+0x04) and free (+0x06) doubly-linked lists
       cleanly from scratch.
"""

import os
import struct
import subprocess
import sys
import tempfile
from pathlib import Path
from capstone import Cs, CS_ARCH_X86, CS_MODE_16

DGROUP_FOFF = 0x572B0
OVL_OFF_TBL_DS = 0x6850
OVL_PARA_TBL_DS = 0x6910


def assemble_16(asm_src: str, base_addr: int) -> bytes:
    """Assemble pure 16-bit x86 using GNU `as --32` + `ld -Ttext base_addr --oformat binary`.
    Returns raw binary bytes with exact PC-relative targets; asserts zero stray 0x66 prefixes."""
    cleaned = "\n".join(line.split(";")[0].rstrip() for line in asm_src.splitlines())
    full_src = ".code16\n.intel_syntax noprefix\n.globl _start\n_start:\n" + cleaned + "\n"
    with tempfile.TemporaryDirectory() as td:
        s_path = Path(td) / "cave.s"
        o_path = Path(td) / "cave.o"
        b_path = Path(td) / "cave.bin"
        s_path.write_text(full_src, encoding="utf-8")
        subprocess.run(["as", "--32", str(s_path), "-o", str(o_path)], check=True)
        subprocess.run(
            ["ld", "-m", "elf_i386", "-Ttext", hex(base_addr), "--oformat", "binary", str(o_path), "-o", str(b_path)],
            check=True,
        )
        code = b_path.read_bytes()
    # Adversarial guard: verify Capstone sees zero 0x66 operand-size prefixes anywhere in cave
    md = Cs(CS_ARCH_X86, CS_MODE_16)
    for ins in md.disasm(code, base_addr):
        if ins.bytes[0] == 0x66:
            raise RuntimeError(f"Unexpected 0x66 32-bit prefix at {ins.address:#x}: {ins.mnemonic} {ins.op_str}")
    return code


def collect_far_call_relocs(code: bytes, base_addr: int) -> list[int]:
    """Use Capstone to find every `lcall 0x1501:xxxx` or `lcall 0x24f8:xxxx` in `code`
    and return the offset of each instruction's 16-bit segment operand within the overlay."""
    md = Cs(CS_ARCH_X86, CS_MODE_16)
    relocs = []
    for ins in md.disasm(code, base_addr):
        if ins.mnemonic == "lcall" and len(ins.bytes) == 5 and ins.bytes[0] == 0x9A:
            seg = struct.unpack_from("<H", ins.bytes, 3)[0]
            if seg in (0x1501, 0x24F8):
                relocs.append(ins.address + 3)
    return relocs


def unpack_mz_overlay(exe: bytes, ovl_no: int):
    foff = struct.unpack_from("<I", exe, DGROUP_FOFF + OVL_OFF_TBL_DS + ovl_no * 4)[0]
    assert exe[foff : foff + 2] == b"MZ", f"Overlay {ovl_no} at {foff:#x} is not MZ"
    e_cblp, e_cp, e_crlc, e_cparhdr = struct.unpack_from("<4H", exe, foff + 2)
    e_lfarlc = struct.unpack_from("<H", exe, foff + 24)[0]
    hdr_sz = e_cparhdr * 16
    img_sz = e_cp * 512 - (512 - e_cblp if e_cblp else 0) - hdr_sz
    hdr_bytes = bytearray(exe[foff : foff + 0x1E])
    relocs = []
    for i in range(e_crlc):
        off, seg = struct.unpack_from("<HH", exe, foff + e_lfarlc + i * 4)
        relocs.append((off, seg))
    img = bytearray(exe[foff + hdr_sz : foff + hdr_sz + img_sz])
    return foff, hdr_bytes, relocs, img


def pack_mz_overlay(hdr_bytes: bytearray, relocs: list[tuple[int, int]], img: bytearray) -> tuple[bytes, int]:
    """Rebuild a valid MS-DOS MZ overlay blob (512-byte padded) and return (blob, para_size)."""
    e_lfarlc = 0x1E
    reloc_bytes = b"".join(struct.pack("<HH", off, seg) for off, seg in relocs)
    raw_hdr_len = e_lfarlc + len(reloc_bytes)
    # Align MZ header to 512 bytes (or 16-byte paragraphs; Unciv/San5 overlays use 0x200-aligned headers)
    hdr_sz = ((raw_hdr_len + 0x1FF) // 0x200) * 0x200
    e_cparhdr = hdr_sz // 16

    total_bytes = hdr_sz + len(img)
    e_cp = (total_bytes + 511) // 512
    e_cblp = total_bytes % 512

    hdr = bytearray(hdr_sz)
    hdr[:0x1E] = hdr_bytes[:0x1E]
    struct.pack_into("<H", hdr, 2, e_cblp)
    struct.pack_into("<H", hdr, 4, e_cp)
    struct.pack_into("<H", hdr, 6, len(relocs))
    struct.pack_into("<H", hdr, 8, e_cparhdr)
    struct.pack_into("<H", hdr, 24, e_lfarlc)
    hdr[e_lfarlc : e_lfarlc + len(reloc_bytes)] = reloc_bytes

    blob = bytearray(hdr) + img
    # Pad total blob to 512-byte boundary for clean file alignment
    pad = (-len(blob)) % 512
    if pad:
        blob += b"\x00" * pad

    para_size = (len(img) + 15) // 16
    return bytes(blob), para_size


def build_ovl11_auto_domestic_asm(cave_addr: int) -> str:
    """
    Replaces monthly_city_growth (ovl 11 offset 0x0138, file 0x7f338).
    Stack frame on entry: [bp+6] = city_id, far callee returning with `retf 2`.
    """
    return f"""
monthly_auto_domestic:
    enter 0x24, 0
    push di
    push si

    ; Check if city is owned (1501:8e32 returns 0 if owned)
    push word ptr [bp + 6]
    .byte 0x9a
    .word 0x8e32, 0x1501
    or ax, ax
    jz mad_owned
    jmp mad_done

mad_owned:
    ; Get city_dyn pointer (1501:848c takes city_id in AX, returns DX:AX)
    mov ax, word ptr [bp + 6]
    .byte 0x9a
    .word 0x848c, 0x1501
    mov es, dx
    mov bx, ax

    ; Save city_ruler [bp-2], officer list head in SI
    mov al, byte ptr es:[bx + 0x18]
    xor ah, ah
    mov word ptr [bp - 2], ax
    mov si, word ptr es:[bx + 4]

    mov word ptr [bp - 4], 0        ; work_count = 0 (max 4 Domestic-assigned officers)
    mov word ptr [bp - 6], 0        ; best_oid = 0 (fallback if 0 Domestic-assigned)
    mov word ptr [bp - 8], 0        ; best_score = 0
    mov word ptr [bp - 12], 0       ; is_fallback = 0
    mov di, 40                      ; safety loop guard

mad_walk_loop:
    cmp si, 0xffff
    je mad_walk_done
    or si, si
    jz mad_walk_done
    cmp si, 0x190
    ja mad_walk_done
    or di, di
    jz mad_walk_done
    dec di

    ; Get officer_dyn pointer (1501:599a(oid) -> DX:AX)
    push si
    .byte 0x9a
    .word 0x599a, 0x1501
    mov es, dx
    mov bx, ax

    ; Save next_oid in [bp-26]
    mov ax, word ptr es:[bx + 2]
    mov word ptr [bp - 26], ax

    ; Verify officer belongs to city_ruler
    mov al, byte ptr es:[bx + 0x15]
    xor ah, ah
    cmp ax, word ptr [bp - 2]
    jne mad_walk_next

    ; Compute base Int + Pol + Cha as fallback candidate score
    xor cx, cx
    mov al, byte ptr es:[bx + 0x0d]
    xor ah, ah
    add cx, ax
    mov al, byte ptr es:[bx + 0x0e]
    add cx, ax
    mov al, byte ptr es:[bx + 0x0f]
    add cx, ax
    cmp cx, word ptr [bp - 8]
    jbe mad_check_duty
    mov word ptr [bp - 8], cx
    mov word ptr [bp - 6], si

mad_check_duty:
    ; Check Domestic duty bit (0x04) in officer_dyn[+0x16]
    test byte ptr es:[bx + 0x16], 0x04
    jz mad_walk_next
    cmp word ptr [bp - 4], 4
    jae mad_walk_next
    inc word ptr [bp - 4]
    call do_officer_work

mad_walk_next:
    mov si, word ptr [bp - 26]
    jmp mad_walk_loop

mad_walk_done:
    ; If 0 Domestic-assigned officers, run top stationed officer at 50% power
    cmp word ptr [bp - 4], 0
    jne mad_done
    mov si, word ptr [bp - 6]
    or si, si
    jz mad_done
    mov word ptr [bp - 12], 1       ; is_fallback = 1
    call do_officer_work

mad_done:
    pop si
    pop di
    leave
    retf 2

; ------------------------------------------------------------------
; do_officer_work: near helper (SI = officer_id, shares BP frame)
; Preserves SI, DI, BP.
; ------------------------------------------------------------------
do_officer_work:
    ; Read effective War, Int, Pol, Cha via game's own accessors
    push si
    .byte 0x9a
    .word 0x5f02, 0x1501            ; War
    mov word ptr [bp - 14], ax

    push si
    .byte 0x9a
    .word 0x5f86, 0x1501            ; Int
    mov word ptr [bp - 16], ax

    push si
    .byte 0x9a
    .word 0x600a, 0x1501            ; Pol
    mov word ptr [bp - 18], ax

    push si
    .byte 0x9a
    .word 0x608e, 0x1501            ; Cha
    mov word ptr [bp - 20], ax

    ; Pick primary specialty stat from highest attribute:
    ;   Pol -> 2 (Commerce), Cha -> 4 (Farming), Int -> 3 (Flood), War -> 5 (Defense)
    mov dx, 2
    mov cx, word ptr [bp - 18]      ; Pol

    mov ax, word ptr [bp - 20]      ; Cha
    cmp ax, cx
    jbe dow_chk_int
    mov cx, ax
    mov dx, 4
dow_chk_int:
    mov ax, word ptr [bp - 16]      ; Int
    cmp ax, cx
    jbe dow_chk_war
    mov cx, ax
    mov dx, 3
dow_chk_war:
    mov ax, word ptr [bp - 14]      ; War
    cmp ax, cx
    jbe dow_chk_order
    mov cx, ax
    mov dx, 5

dow_chk_order:
    ; If Cha-led (stat 4) and Order (stat 1) < 92, 40% chance main focus is Order (1)
    cmp dx, 4
    jne dow_rnd_roll
    mov word ptr [bp - 22], dx
    push word ptr [bp + 6]
    mov ax, 1
    .byte 0x9a
    .word 0x9284, 0x1501
    cmp ax, 92
    jae dow_restore_main
    mov ax, 100
    .byte 0x9a
    .word 0xe166, 0x24f8
    cmp ax, 40
    jae dow_restore_main
    mov word ptr [bp - 22], 1
dow_restore_main:
    mov dx, word ptr [bp - 22]

dow_rnd_roll:
    ; Controlled monthly randomness: 70% primary specialty, 30% random domestic task (1..5)
    mov word ptr [bp - 22], dx
    mov ax, 100
    .byte 0x9a
    .word 0xe166, 0x24f8
    cmp ax, 70
    jb dow_find_unmaxed
    mov ax, 5
    .byte 0x9a
    .word 0xe166, 0x24f8
    inc ax                          ; 1..5
    mov word ptr [bp - 22], ax

dow_find_unmaxed:
    ; Try up to 5 stats starting at [bp-22] to find one below city max
    mov cx, 5
dow_scan_loop:
    push cx
    push word ptr [bp + 6]
    mov ax, word ptr [bp - 22]
    .byte 0x9a
    .word 0x9284, 0x1501            ; cur = get_city_stat(city, stat)
    mov word ptr [bp - 28], ax

    push word ptr [bp + 6]
    mov ax, word ptr [bp - 22]
    .byte 0x9a
    .word 0x9370, 0x1501            ; max = get_city_stat_max(city, stat)
    pop cx
    cmp word ptr [bp - 28], ax
    jb dow_apply_stat

    ; Stat is maxed -> try next stat (wrap 6 -> 1)
    inc word ptr [bp - 22]
    cmp word ptr [bp - 22], 6
    jb dow_scan_next
    mov word ptr [bp - 22], 1
dow_scan_next:
    loop dow_scan_loop
    ret                             ; All 5 stats already maxed!

dow_apply_stat:
    ; Look up the officer attribute matching chosen_stat [bp-22]
    mov bx, word ptr [bp - 22]
    cmp bx, 1
    je dow_attr_cha
    cmp bx, 2
    je dow_attr_pol
    cmp bx, 3
    je dow_attr_int
    cmp bx, 4
    je dow_attr_cha
    ; else 5 = Defense -> War
    mov ax, word ptr [bp - 14]
    jmp dow_calc_big
dow_attr_pol:
    mov ax, word ptr [bp - 18]
    jmp dow_calc_big
dow_attr_int:
    mov ax, word ptr [bp - 16]
    jmp dow_calc_small
dow_attr_cha:
    mov ax, word ptr [bp - 20]
    cmp bx, 1
    je dow_calc_small

dow_calc_big:
    ; Commerce / Farming / Defense (scale 0..999): gain = (attr / 4) + rand(7) + 2
    shr ax, 2
    add ax, 2
    mov word ptr [bp - 24], ax
    mov ax, 7
    .byte 0x9a
    .word 0xe166, 0x24f8
    add ax, word ptr [bp - 24]
    jmp dow_scale_fallback

dow_calc_small:
    ; Flood / Order (scale 0..100): gain = (attr / 18) + rand(3) + 1
    xor dx, dx
    mov cx, 18
    div cx
    inc ax
    mov word ptr [bp - 24], ax
    mov ax, 3
    .byte 0x9a
    .word 0xe166, 0x24f8
    add ax, word ptr [bp - 24]

dow_scale_fallback:
    cmp word ptr [bp - 12], 0
    je dow_commit
    shr ax, 1
    cmp ax, 1
    jae dow_commit
    mov ax, 1

dow_commit:
    push word ptr [bp + 6]
    mov dx, ax
    mov ax, word ptr [bp - 22]
    .byte 0x9a
    .word 0x92d6, 0x1501            ; add_city_stat(city, chosen_stat, gain)

    ; Tiny secondary trickle for dedicated Domestic officers working on Order/Flood/Defense:
    ; adds +(Pol/16 + 1) to Commerce (2) or Farming (4) so economy never stalls.
    cmp word ptr [bp - 12], 0
    jne dow_ret
    mov ax, word ptr [bp - 22]
    cmp ax, 2
    je dow_ret
    cmp ax, 4
    je dow_ret
    mov ax, 2
    .byte 0x9a
    .word 0xe166, 0x24f8
    shl ax, 1
    add ax, 2                       ; 2 (Commerce) or 4 (Farming)
    mov word ptr [bp - 30], ax
    mov dx, word ptr [bp - 18]      ; Pol
    shr dx, 4
    inc dx
    push word ptr [bp + 6]
    mov ax, word ptr [bp - 30]
    .byte 0x9a
    .word 0x92d6, 0x1501
dow_ret:
    ret
"""


def build_ovl5_random_map_asm(cave_addr: int) -> str:
    """
    Appended into ovl 5:
    1. get_scenario_title_ext (hooked from 0x6a938, ovl off 0x0338):
       Handles idx 0..10 natively (0x32dc + idx) and idx 11 (Scenario 12)
       by copying Scenario 1's date prefix ("184年 1月 ") + "RANDOM MAP\\0".
    2. scenario_select_menu_12 (hooked from 0x6ac18, ovl off 0x0618):
       Displays all 12 scenarios (1..11 original + 12 RANDOM MAP).
    3. load_scenario_hook (called from 0x6aaa5, ovl off 0x04a5):
       Calls 1501:5646(scenario_num); if scenario_num == 12, executes full
       21-ruler in-game randomizer:
         * Sets DS:0x004a (num_rulers) = 21 so ALL 21 ruler buttons are real,
           non-empty historical rulers (zero empty slots!).
         * Shuffles all 300 officers and picks 21 random historical leaders,
           assigning them to 21 distinct random capital cities (out of 47).
         * Deals 6 random officers to each ruler (7 total per ruler = 147 active:
           2 Domestic, 1 Personnel, 1 Diplomacy, 2 Military + Ruler).
         * Scatters the remaining 153 officers as Free (在野) across all 47 cities.
    4. skip_nbdata_hook (hooked from 0x6ab38, ovl off 0x0538):
       Skips loading NBDATA.S5 over officer slots 293..400 when scenario_num == 12
       so historical officers 293..300 are NEVER wiped to empty!
    5. clamp_ruler_buttons_hook (hooked from 0x6b5d4, ovl off 0x0fd4):
       Computes total_buttons = min(num_rulers + 3, 21) and initializes labels 1..total,
       keeping 1..11 identical while preventing 21+3=24 overflow on Scenario 12.
    6. skip_newruler_deselect_hook (hooked from 0x6bd2e, ovl off 0x172e):
       On Scenario 12, prevents deselecting a ruler with oid >= 293 from wiping them
       as a custom New Ruler.
    """
    return f"""
; ==================================================================
; 1. get_scenario_title_ext (AX = 0..11, returns AX = DS ptr, retf)
; ==================================================================
get_scenario_title_ext:
    push si
    cmp ax, 11
    je gst_scen12
    add ax, 0x32dc
    .byte 0x9a
    .word 0x28d2, 0x1501
    pop si
    retf

gst_scen12:
    mov ax, 0x32dc
    .byte 0x9a
    .word 0x28d2, 0x1501            ; AX = DS ptr to "184年 1月 ..."
    ; Overwrite [DS:AX + 11..21] with "RANDOM MAP\\0"
    mov bx, ax
    mov word ptr [bx + 11], 0x4152  ; "RA"
    mov word ptr [bx + 13], 0x444e  ; "ND"
    mov word ptr [bx + 15], 0x4d4f  ; "OM"
    mov word ptr [bx + 17], 0x4d20  ; " M"
    mov word ptr [bx + 19], 0x5041  ; "AP"
    mov byte ptr [bx + 21], 0x00    ; NUL
    pop si
    retf

; ==================================================================
; 2. scenario_select_menu_12 (returns AX = 1..12 or 0, retf)
; ==================================================================
scenario_select_menu_12:
    enter 0x132, 0
    push di
    push si

    xor di, di
    lea ax, [bp - 0x1a]             ; 12 near pointers at [bp-0x1a .. bp-0x04]
    mov word ptr [bp - 2], ax
    lea si, [bp - 0x130]            ; 12 x 23-byte strings (0x114 bytes)

ssm_loop:
    push ss
    push si
    mov ax, di
    push cs
    call get_scenario_title_ext
    push ds
    push ax
    .byte 0x9a
    .word 0xe48c, 0x24f8            ; far strcpy(ss:si, ds:ax)
    mov bx, word ptr [bp - 2]
    add word ptr [bp - 2], 2
    mov word ptr [bx], si
    add si, 0x17
    inc di
    cmp di, 12
    jb ssm_loop

    push 0x0b                       ; X pos
    push 0x00                       ; Y pos
    mov ax, 0x0c                    ; 12 menu items
    lea bx, [bp - 0x1a]
    mov dx, 1
    .byte 0x9a
    .word 0x1a4e, 0x24f8            ; show_menu_list
    mov si, ax
    cmp si, -1
    je ssm_cancel
    cmp si, 0x0c
    jae ssm_cancel
    lea ax, [si + 1]
    jmp ssm_exit
ssm_cancel:
    xor ax, ax
ssm_exit:
    pop si
    pop di
    leave
    retf

; ==================================================================
; 4. skip_nbdata_hook (hooked at ovl5:0x0538 / file 0x6ab38)
;    Prevents NBDATA.S5 from wiping Scen 12's historical officers 293..300!
; ==================================================================
skip_nbdata_hook:
    cmp byte ptr [0x01e7], 12
    jne snb_orig
    retf
snb_orig:
    enter 6, 0
    push si
    jmp 0x053d

; ==================================================================
; 5. clamp_ruler_buttons_hook (hooked at ovl5:0x0fd4 / file 0x6b5d4)
;    Computes [si+0x12b] = min([si+0x12c] + 3, 21) and fills labels 1..total.
; ==================================================================
clamp_ruler_buttons_hook:
    mov ax, word ptr [si + 0x12c]
    add ax, 3
    cmp ax, 21
    jbe crb_ok
    mov ax, 21
crb_ok:
    mov byte ptr [si + 0x12b], al
    mov word ptr [bp - 10], 1
    cmp ax, 1
    jb crb_done
crb_loop:
    push word ptr [bp - 10]
    push si
    push cs
    call 0x086e                     ; 0x6ae6e (fill ruler button label)
    mov ax, word ptr [bp - 10]
    mov word ptr [bp - 2], ax
    inc word ptr [bp - 10]
    mov al, byte ptr [si + 0x12b]
    xor ah, ah
    cmp word ptr [bp - 10], ax
    jbe crb_loop
crb_done:
    jmp 0x100d                      ; 0x6b60d

; ==================================================================
; 6. skip_newruler_deselect_hook (hooked at ovl5:0x172e / file 0x6bd2e)
;    On Scenario 12, never treat officers >= 293 as custom New Rulers.
; ==================================================================
skip_newruler_deselect_hook:
    cmp byte ptr [0x01e7], 12
    je snrd_normal
    cmp word ptr [bp - 8], 0x125
    jb snrd_normal
    jmp 0x1737                      ; 0x6bd37 (original New Ruler deselect)
snrd_normal:
    jmp 0x17d2                      ; 0x6bdd2 (normal historical ruler deselect)

; ==================================================================
; 3. load_scenario_hook (AX = scenario_num, retf)
;    Called at 0x6aaa5 in place of lcall 1501:5646
; ==================================================================
load_scenario_hook:
    push ax
    .byte 0x9a
    .word 0x5646, 0x1501            ; set_scenario_num(AX)
    pop ax
    cmp ax, 12
    je rnd_start
    retf

rnd_start:
    ; Stack frame layout (~700 bytes out of 8KB stack):
    ;   [bp-2]           : uint16 prng_state
    ;   [bp-4]           : uint16 num_officers (300)
    ;   [bp-6]           : uint16 tmp_slot
    ;   [bp-8]           : uint16 tmp_city
    ;   [bp-10]          : uint16 tmp_ruler
    ;   [bp-12]          : uint16 tmp_oid
    ;   [bp-0x3c..-0x0e] : uint8  city_perm[47]    (47 bytes @ bp-0x3c)
    ;   [bp-0x29c..-0x45]: uint16 officer_pool[300] (600 bytes @ bp-0x29c)
    enter 0x2a4, 0
    push di
    push si

    ; Seed PRNG from BIOS tick counter at 0040:006C
    mov ax, 0x0040
    mov es, ax
    mov ax, word ptr es:[0x006c]
    xor ax, word ptr es:[0x006e]
    xor ax, 0x5a3d
    or ax, 1
    mov word ptr [bp - 2], ax

    ; Read num_officers from DS:0x0044 (capped at 300)
    mov ax, word ptr [0x0044]
    cmp ax, 300
    jbe rnd_noff_ok
    mov ax, 300
rnd_noff_ok:
    mov word ptr [bp - 4], ax

    ; Activate ALL 21 ruler slots so zero ruler buttons are ever empty!
    mov byte ptr [0x004a], 21

    ; --- Step A: Initialize & Fisher-Yates shuffle city_perm[0..46] = 1..47 ---
    lea bx, [bp - 0x3c]
    mov cx, 47
    mov al, 1
rnd_init_cperm:
    mov byte ptr ss:[bx], al
    inc bx
    inc al
    loop rnd_init_cperm

    mov si, 46
rnd_shuf_city:
    mov cx, si
    inc cx
    call rnd_mod
    lea bx, [bp - 0x3c]
    mov di, bx
    add di, ax
    add bx, si
    mov al, byte ptr ss:[bx]
    mov dl, byte ptr ss:[di]
    mov byte ptr ss:[bx], dl
    mov byte ptr ss:[di], al
    dec si
    jnz rnd_shuf_city

    ; --- Step B: Reset all 47 cities & randomize starting city stats ---
    mov si, 1
rnd_reset_cities:
    mov ax, si
    .byte 0x9a
    .word 0x848c, 0x1501            ; DX:AX = city_dyn(si)
    mov es, dx
    mov bx, ax
    mov word ptr es:[bx + 4], 0xffff
    mov word ptr es:[bx + 6], 0xffff
    mov word ptr es:[bx + 8], 0xffff
    mov word ptr es:[bx + 0x0a], 0xffff
    mov byte ptr es:[bx + 0x16], 0xff
    mov byte ptr es:[bx + 0x17], 0xff
    mov byte ptr es:[bx + 0x18], 0xff

    mov cx, 1800
    call rnd_mod
    add ax, 800
    mov word ptr es:[bx + 0x0c], ax

    mov cx, 250
    call rnd_mod
    add ax, 150
    mov word ptr es:[bx + 0x0e], ax

    mov cx, 45
    call rnd_mod
    add ax, 45
    mov byte ptr es:[bx + 0x19], al

    mov cx, 25
    call rnd_mod
    add ax, 65
    mov byte ptr es:[bx + 0x1a], al

    ; Commerce: 25%..75% of max_commerce (1501:90a4)
    push si
    .byte 0x9a
    .word 0x90a4, 0x1501
    mov dx, ax
    shr dx, 2
    mov cx, ax
    shr cx, 1
    or cx, cx
    jnz rnd_com_ok
    mov cx, 1
rnd_com_ok:
    push dx
    call rnd_mod
    pop dx
    add ax, dx
    push ax
    mov ax, si
    .byte 0x9a
    .word 0x848c, 0x1501
    mov es, dx
    mov bx, ax
    pop ax
    mov word ptr es:[bx + 0x12], ax

    ; Farming: 25%..75% of max_farming (1501:90bc)
    push si
    .byte 0x9a
    .word 0x90bc, 0x1501
    mov dx, ax
    shr dx, 2
    mov cx, ax
    shr cx, 1
    or cx, cx
    jnz rnd_frm_ok
    mov cx, 1
rnd_frm_ok:
    push dx
    call rnd_mod
    pop dx
    add ax, dx
    push ax
    mov ax, si
    .byte 0x9a
    .word 0x848c, 0x1501
    mov es, dx
    mov bx, ax
    pop ax
    mov word ptr es:[bx + 0x14], ax

    inc si
    cmp si, 47
    jbe rnd_reset_cities

    ; --- Step C: Build & Fisher-Yates shuffle ALL officers [1..num_officers] ---
    mov cx, word ptr [bp - 4]
    lea bx, [bp - 0x29c]
    mov ax, 1
rnd_init_opool:
    mov word ptr ss:[bx], ax
    add bx, 2
    inc ax
    loop rnd_init_opool

    mov si, word ptr [bp - 4]
    dec si
rnd_shuf_pool:
    mov cx, si
    inc cx
    call rnd_mod
    shl ax, 1
    mov di, si
    shl di, 1
    lea bx, [bp - 0x29c]
    add di, bx
    add bx, ax
    mov ax, word ptr ss:[bx]
    mov dx, word ptr ss:[di]
    mov word ptr ss:[bx], dx
    mov word ptr ss:[di], ax
    dec si
    jnz rnd_shuf_pool

    ; --- Step D: Assign ALL 21 rulers (pool[0..20]) to 21 random capitals (city_perm[0..20]) ---
    mov si, 1                       ; r = 1..21
rnd_assign_rulers:
    ; cap = city_perm[r - 1]
    lea bx, [bp - 0x3c]
    add bx, si
    dec bx
    mov al, byte ptr ss:[bx]
    xor ah, ah
    mov word ptr [bp - 8], ax       ; tmp_city = cap

    ; leader_oid = officer_pool[r - 1]
    mov di, si
    dec di
    shl di, 1
    lea bx, [bp - 0x29c]
    add bx, di
    mov ax, word ptr ss:[bx]
    mov word ptr [bp - 12], ax      ; tmp_oid = leader_oid

    ; Initialize ruler_struct(r)
    push si
    .byte 0x9a
    .word 0x945a, 0x1501            ; DX:AX = ruler_ptr
    mov es, dx
    mov bx, ax

    mov ax, word ptr [bp - 12]
    mov word ptr es:[bx + 0], ax    ; leader_oid
    mov word ptr es:[bx + 2], 0
    mov word ptr es:[bx + 4], 0
    mov word ptr es:[bx + 6], 0
    mov word ptr es:[bx + 8], 0

    ; Reputation/Fame (300..599)
    mov cx, 300
    call rnd_mod
    add ax, 300
    mov word ptr es:[bx + 0x0a], ax

    ; Clear advisor, randomize Gold (6000..10999) & Food (12000..21999)
    mov word ptr es:[bx + 0x0c], 0xffff
    mov cx, 5000
    call rnd_mod
    add ax, 6000
    mov word ptr es:[bx + 0x0e], ax
    mov word ptr es:[bx + 0x10], 0
    mov cx, 10000
    call rnd_mod
    add ax, 12000
    mov word ptr es:[bx + 0x12], ax
    mov word ptr es:[bx + 0x14], 0

    ; Capital city head & sentinel
    mov al, byte ptr [bp - 8]
    mov byte ptr es:[bx + 0x16], al
    mov byte ptr es:[bx + 0x17], 0xff

    ; Initialize hostility table (+0x19..+0x2d): 20 toward other rulers, 0 toward self
    push bx
    add bx, 0x19
    mov cx, 21
    mov dx, 1
rnd_init_host:
    mov al, 20
    cmp dx, si
    jne rnd_host_set
    xor al, al
rnd_host_set:
    mov byte ptr es:[bx], al
    inc bx
    inc dx
    loop rnd_init_host
    pop bx

    ; Update cap city ownership (prev=0, next=0xff, ruler=r)
    mov ax, word ptr [bp - 8]
    .byte 0x9a
    .word 0x848c, 0x1501
    mov es, dx
    mov bx, ax
    mov byte ptr es:[bx + 0x16], 0x00
    mov byte ptr es:[bx + 0x17], 0xff
    mov ax, si
    mov byte ptr es:[bx + 0x18], al

    ; Initialize leader officer & link into cap city active list (+0x04)
    push word ptr [bp - 12]
    .byte 0x9a
    .word 0x599a, 0x1501
    mov es, dx
    mov bx, ax
    mov al, byte ptr [bp - 8]
    mov byte ptr es:[bx + 0x14], al
    mov ax, si
    mov byte ptr es:[bx + 0x15], al
    mov byte ptr es:[bx + 0x13], 100
    mov byte ptr es:[bx + 0x12], 0xff
    cmp word ptr es:[bx + 4], 2000
    jae rnd_ldr_mrt_ok
    mov word ptr es:[bx + 4], 2000
rnd_ldr_mrt_ok:
    cmp word ptr es:[bx + 6], 15000
    jae rnd_ldr_max_ok
    mov word ptr es:[bx + 6], 15000
rnd_ldr_max_ok:
    cmp word ptr es:[bx + 8], 10000
    jae rnd_ldr_trp_ok
    mov word ptr es:[bx + 8], 10000
rnd_ldr_trp_ok:
    mov byte ptr es:[bx + 0x10], 65
    mov byte ptr es:[bx + 0x11], 65
    ; Exact ruler duty mask (preserve upper bits, set 0x3b)
    mov al, byte ptr es:[bx + 0x16]
    and al, 0xc0
    or al, 0x3b
    mov byte ptr es:[bx + 0x16], al

    mov ax, word ptr [bp - 8]
    mov dx, word ptr [bp - 12]
    mov cx, 4
    call link_officer_to_city

    inc si
    cmp si, 21
    jbe rnd_assign_rulers

    ; --- Step E: Deal pool[21..146] (21 x 6 = 126 subordinates) + scatter pool[147..] as Free ---
    mov si, 21                      ; idx = 21 .. num_officers-1
rnd_deal_loop:
    cmp si, word ptr [bp - 4]
    jb rnd_deal_body
    jmp rnd_done

rnd_deal_body:
    mov di, si
    shl di, 1
    lea bx, [bp - 0x29c]
    add bx, di
    mov ax, word ptr ss:[bx]
    mov word ptr [bp - 12], ax      ; tmp_oid = pool[idx]

    cmp si, 147                     ; 21 + 21*6 = 147
    jae rnd_make_free

    ; Active subordinate: rel = idx - 21 (0..125), r = (rel % 21) + 1, slot = rel / 21 (0..5)
    mov ax, si
    sub ax, 21
    xor dx, dx
    mov cx, 21
    div cx                          ; AX = slot (0..5), DX = r-1 (0..20)
    mov word ptr [bp - 6], ax       ; tmp_slot
    mov word ptr [bp - 10], dx
    inc word ptr [bp - 10]          ; tmp_ruler = r (1..21)

    lea bx, [bp - 0x3c]
    add bx, dx
    mov al, byte ptr ss:[bx]
    xor ah, ah
    mov word ptr [bp - 8], ax       ; tmp_city = cap[r-1]

    push word ptr [bp - 12]
    .byte 0x9a
    .word 0x599a, 0x1501
    mov es, dx
    mov bx, ax

    mov al, byte ptr [bp - 8]
    mov byte ptr es:[bx + 0x14], al
    mov al, byte ptr [bp - 10]
    mov byte ptr es:[bx + 0x15], al

    mov cx, 10
    call rnd_mod
    add al, 90
    mov byte ptr es:[bx + 0x13], al

    cmp word ptr es:[bx + 4], 1000
    jae rnd_sub_mrt_ok
    mov word ptr es:[bx + 4], 1000
rnd_sub_mrt_ok:
    cmp word ptr es:[bx + 6], 10000
    jae rnd_sub_max_ok
    mov word ptr es:[bx + 6], 10000
rnd_sub_max_ok:
    cmp word ptr es:[bx + 8], 4000
    jae rnd_sub_trp_ok
    mov word ptr es:[bx + 8], 4000
rnd_sub_trp_ok:
    mov byte ptr es:[bx + 0x10], 60
    mov byte ptr es:[bx + 0x11], 60
    mov byte ptr es:[bx + 0x12], 0xff

    ; Balanced duties: slot 0,1 -> 0x04 (Domestic), 2 -> 0x02 (Personnel), 3 -> 0x08 (Diplomacy), 4,5 -> 0x01 (Military)
    mov ax, word ptr [bp - 6]
    mov dl, 0x04
    cmp ax, 2
    jb rnd_set_duty
    mov dl, 0x02
    je rnd_set_duty
    mov dl, 0x08
    cmp ax, 3
    je rnd_set_duty
    mov dl, 0x01
rnd_set_duty:
    mov al, byte ptr es:[bx + 0x16]
    and al, 0xc0
    or al, dl
    mov byte ptr es:[bx + 0x16], al

    mov ax, word ptr [bp - 8]
    mov dx, word ptr [bp - 12]
    mov cx, 4
    call link_officer_to_city
    jmp rnd_deal_next

rnd_make_free:
    mov cx, 47
    call rnd_mod
    inc ax
    mov word ptr [bp - 8], ax

    push word ptr [bp - 12]
    .byte 0x9a
    .word 0x599a, 0x1501
    mov es, dx
    mov bx, ax

    mov al, byte ptr [bp - 8]
    mov byte ptr es:[bx + 0x14], al
    mov byte ptr es:[bx + 0x15], 0xff
    mov byte ptr es:[bx + 0x13], 1
    mov word ptr es:[bx + 8], 0
    mov byte ptr es:[bx + 0x10], 0
    mov byte ptr es:[bx + 0x11], 0
    mov byte ptr es:[bx + 0x12], 0xff
    mov al, byte ptr es:[bx + 0x16]
    and al, 0xc0
    or al, 0x20
    mov byte ptr es:[bx + 0x16], al

    mov ax, word ptr [bp - 8]
    mov dx, word ptr [bp - 12]
    mov cx, 6
    call link_officer_to_city

rnd_deal_next:
    inc si
    jmp rnd_deal_loop

rnd_done:
    pop si
    pop di
    leave
    retf

; ------------------------------------------------------------------
; rnd_mod: CX = modulus (> 0) -> returns AX = prng() % CX
; Preserves BX, SI, DI, ES. Clobbers AX, DX.
; ------------------------------------------------------------------
rnd_mod:
    mov ax, word ptr [bp - 2]
    mov dx, ax
    shl ax, 7
    xor ax, dx
    mov dx, ax
    shr ax, 9
    xor ax, dx
    mov dx, ax
    shl ax, 8
    xor ax, dx
    or ax, ax
    jnz rnd_nz
    mov ax, 0xace1
rnd_nz:
    mov word ptr [bp - 2], ax
    xor dx, dx
    div cx
    mov ax, dx
    ret

; ------------------------------------------------------------------
; link_officer_to_city: AX = city_id, DX = oid, CX = list_off (4 or 6)
; Inserts oid at head of city_dyn[list_off] doubly-linked list.
; Preserves SI, DI.
; ------------------------------------------------------------------
link_officer_to_city:
    push si
    push di
    mov si, dx
    mov di, cx

    .byte 0x9a
    .word 0x848c, 0x1501
    mov es, dx
    mov bx, ax
    add bx, di
    mov cx, word ptr es:[bx]
    mov word ptr es:[bx], si

    push cx
    push si
    .byte 0x9a
    .word 0x599a, 0x1501
    mov es, dx
    mov bx, ax
    pop cx
    mov word ptr es:[bx + 0], 0x0000
    mov word ptr es:[bx + 2], cx

    cmp cx, 0xffff
    je link_done
    or cx, cx
    jz link_done
    push cx
    .byte 0x9a
    .word 0x599a, 0x1501
    mov es, dx
    mov bx, ax
    mov word ptr es:[bx + 0], si

link_done:
    pop di
    pop si
    ret
"""


def patch_main_exe(orig_path: Path, out_path: Path):
    exe = bytearray(orig_path.read_bytes())

    # --------------------------------------------------------------
    # Patch 1: Disable AI's old manual domestic spam at resident 0x0e402
    #   Original: 55 8b ec 56 ff 76 08 ... (ai_try_domestic_affairs, retf 4)
    #   Patched : 33 c0 ca 04 00 (xor ax, ax; retf 4)
    # --------------------------------------------------------------
    assert exe[0x0E402:0x0E407] == bytes([0x55, 0x8B, 0xEC, 0x56, 0xFF]), "Unexpected bytes at 0x0e402"
    exe[0x0E402:0x0E407] = bytes([0x33, 0xC0, 0xCA, 0x04, 0x00])
    print("[1/3] Patched resident 0x0e402 (disabled AI redundant manual domestic spam)")

    # --------------------------------------------------------------
    # Patch 2: Relocate & expand ovl 11 (Simplified Officer-Driven Auto-Domestic)
    # --------------------------------------------------------------
    ovl11_orig_foff, ovl11_hdr, ovl11_relocs, ovl11_img = unpack_mz_overlay(exe, 11)
    # Align cave to 16 bytes at end of ovl 11 image
    while len(ovl11_img) % 16 != 0:
        ovl11_img.append(0x90)
    ovl11_cave = len(ovl11_img)

    ovl11_asm = build_ovl11_auto_domestic_asm(ovl11_cave)
    ovl11_code = assemble_16(ovl11_asm, ovl11_cave)
    ovl11_new_relocs = collect_far_call_relocs(ovl11_code, ovl11_cave)
    print(f"[2/3] Assembled ovl 11 auto-domestic cave: {len(ovl11_code)} bytes @ ovl11:{ovl11_cave:#x}, {len(ovl11_new_relocs)} relocs")

    ovl11_img.extend(ovl11_code)
    for r in ovl11_new_relocs:
        ovl11_relocs.append((r, 0))

    # Hook ovl 11 offset 0x0138 (file 0x7f338 = monthly_city_growth) -> jmp near ovl11_cave
    hook_off = 0x0138
    assert ovl11_img[hook_off : hook_off + 4] == bytes([0xC8, 0x06, 0x00, 0x00]), "Unexpected prologue at ovl11:0138"
    jmp_rel = (ovl11_cave - (hook_off + 3)) & 0xFFFF
    ovl11_img[hook_off : hook_off + 4] = bytes([0xE9]) + struct.pack("<H", jmp_rel) + bytes([0x90])

    # Remove any old relocs inside overwritten bytes (none in 0x0138..0x013c, verify!)
    ovl11_relocs = [(o, s) for (o, s) in ovl11_relocs if not (s == 0 and hook_off <= o < hook_off + 4)]

    ovl11_blob, ovl11_paras = pack_mz_overlay(ovl11_hdr, ovl11_relocs, ovl11_img)

    # --------------------------------------------------------------
    # Patch 3: Relocate & expand ovl 5 (Scenario 12 RANDOM MAP unlock + randomizer)
    # --------------------------------------------------------------
    ovl5_orig_foff, ovl5_hdr, ovl5_relocs, ovl5_img = unpack_mz_overlay(exe, 5)
    while len(ovl5_img) % 16 != 0:
        ovl5_img.append(0x90)
    ovl5_cave = len(ovl5_img)

    ovl5_asm = build_ovl5_random_map_asm(ovl5_cave)
    ovl5_asm_wrapped = """
    jmp get_scenario_title_ext
    jmp scenario_select_menu_12
    jmp load_scenario_hook
    jmp skip_nbdata_hook
    jmp clamp_ruler_buttons_hook
    jmp skip_newruler_deselect_hook
""" + ovl5_asm
    ovl5_code = assemble_16(ovl5_asm_wrapped, ovl5_cave)
    ovl5_new_relocs = collect_far_call_relocs(ovl5_code, ovl5_cave)

    # Disassemble first 6 jump stubs to get exact entry addresses
    md = Cs(CS_ARCH_X86, CS_MODE_16)
    first6 = list(md.disasm(ovl5_code[:24], ovl5_cave))[:6]
    assert all(i.mnemonic == "jmp" for i in first6), f"Expected 6 jmp stubs, got {[i.mnemonic for i in first6]}"
    addr_gst, addr_ssm, addr_lsh, addr_snb, addr_crb, addr_snrd = [i.address for i in first6]
    print(f"[3/3] Assembled ovl 5 random-map cave: {len(ovl5_code)} bytes @ ovl5:{ovl5_cave:#x}, {len(ovl5_new_relocs)} relocs")
    print(f"      Entry stubs: gst={addr_gst:#x}, ssm={addr_ssm:#x}, lsh={addr_lsh:#x}, snb={addr_snb:#x}, crb={addr_crb:#x}, snrd={addr_snrd:#x}")

    ovl5_img.extend(ovl5_code)
    for r in ovl5_new_relocs:
        ovl5_relocs.append((r, 0))

    # Hook 3A: 0x6a938 (ovl5 off 0x0338 = get_scenario_title) -> jmp near addr_gst
    off_gst = 0x0338
    assert ovl5_img[off_gst : off_gst + 4] == bytes([0xC8, 0x16, 0x00, 0x00]), "Unexpected bytes at ovl5:0338"
    ovl5_img[off_gst : off_gst + 4] = bytes([0xE9]) + struct.pack("<H", (addr_gst - (off_gst + 3)) & 0xFFFF) + bytes([0x90])

    # Hook 3B: 0x6ac18 (ovl5 off 0x0618 = scenario_select_menu) -> jmp near addr_ssm
    off_ssm = 0x0618
    assert ovl5_img[off_ssm : off_ssm + 4] == bytes([0xC8, 0x16, 0x01, 0x00]), "Unexpected bytes at ovl5:0618"
    ovl5_img[off_ssm : off_ssm + 4] = bytes([0xE9]) + struct.pack("<H", (addr_ssm - (off_ssm + 3)) & 0xFFFF) + bytes([0x90])

    # Hook 3C: 0x6aaa5 (ovl5 off 0x04a5 = lcall 1501:5646) -> push cs; call near addr_lsh; nop
    off_lsh = 0x04A5
    assert ovl5_img[off_lsh : off_lsh + 5] == bytes([0x9A, 0x46, 0x56, 0x01, 0x15]), "Unexpected bytes at ovl5:04a5"
    call_rel = (addr_lsh - (off_lsh + 4)) & 0xFFFF
    ovl5_img[off_lsh : off_lsh + 5] = bytes([0x0E, 0xE8]) + struct.pack("<H", call_rel) + bytes([0x90])

    # Hook 3D: 0x6ab38 (ovl5 off 0x0538 = load_new_officers) -> jmp near addr_snb; nop; nop
    off_snb = 0x0538
    assert ovl5_img[off_snb : off_snb + 5] == bytes([0xC8, 0x06, 0x00, 0x00, 0x56]), "Unexpected bytes at ovl5:0538"
    ovl5_img[off_snb : off_snb + 5] = bytes([0xE9]) + struct.pack("<H", (addr_snb - (off_snb + 3)) & 0xFFFF) + bytes([0x90, 0x90])

    # Hook 3E: 0x6b5d4 (ovl5 off 0x0fd4 = ruler buttons init) -> jmp near addr_crb; nop
    off_crb = 0x0FD4
    assert ovl5_img[off_crb : off_crb + 4] == bytes([0x8A, 0x84, 0x2C, 0x01]), "Unexpected bytes at ovl5:0fd4"
    ovl5_img[off_crb : off_crb + 4] = bytes([0xE9]) + struct.pack("<H", (addr_crb - (off_crb + 3)) & 0xFFFF) + bytes([0x90])

    # Hook 3F: 0x6bd2e (ovl5 off 0x172e = deselect ruler >= 293 check) -> jmp near addr_snrd; nop; nop
    off_snrd = 0x172E
    assert ovl5_img[off_snrd : off_snrd + 5] == bytes([0x81, 0x7E, 0xF8, 0x25, 0x01]), "Unexpected bytes at ovl5:172e"
    ovl5_img[off_snrd : off_snrd + 5] = bytes([0xE9]) + struct.pack("<H", (addr_snrd - (off_snrd + 3)) & 0xFFFF) + bytes([0x90, 0x90])

    # CRITICAL: remove old relocation entry at ovl5:04a8 (segment word of replaced lcall 1501:5646)!
    before_cnt = len(ovl5_relocs)
    ovl5_relocs = [(o, s) for (o, s) in ovl5_relocs if not (s == 0 and o == off_lsh + 3)]
    assert len(ovl5_relocs) == before_cnt - 1, "Expected to remove 1 stale reloc at ovl5:04a8!"

    ovl5_blob, ovl5_paras = pack_mz_overlay(ovl5_hdr, ovl5_relocs, ovl5_img)

    # --------------------------------------------------------------
    # Append relocated ovl 11 and ovl 5 to the end of MAIN.EXE (512B aligned)
    # and update DS:0x6850 (file offset) and DS:0x6910 (paragraph size)
    # --------------------------------------------------------------
    pad = (-len(exe)) % 512
    if pad:
        exe += b"\x00" * pad

    new_ovl11_foff = len(exe)
    exe += ovl11_blob
    new_ovl5_foff = len(exe)
    exe += ovl5_blob

    struct.pack_into("<I", exe, DGROUP_FOFF + OVL_OFF_TBL_DS + 11 * 4, new_ovl11_foff)
    struct.pack_into("<H", exe, DGROUP_FOFF + OVL_PARA_TBL_DS + 11 * 4, ovl11_paras)

    struct.pack_into("<I", exe, DGROUP_FOFF + OVL_OFF_TBL_DS + 5 * 4, new_ovl5_foff)
    struct.pack_into("<H", exe, DGROUP_FOFF + OVL_PARA_TBL_DS + 5 * 4, ovl5_paras)

    out_path.write_bytes(exe)
    print(f"\nWrote patched MAIN.EXE ({len(exe)} bytes) -> {out_path}")
    print(f"  ovl 11: {ovl11_orig_foff:#x} -> {new_ovl11_foff:#x} (paras={ovl11_paras:#x}, img={len(ovl11_img):#x})")
    print(f"  ovl  5: {ovl5_orig_foff:#x} -> {new_ovl5_foff:#x} (paras={ovl5_paras:#x}, img={len(ovl5_img):#x})")


if __name__ == "__main__":
    root = Path(__file__).resolve().parent.parent
    orig = root / "original" / "unpacked" / "MAIN.EXE"
    out = Path(sys.argv[1]) if len(sys.argv) > 1 else (root / "original" / "patched_MAIN.EXE")
    patch_main_exe(orig, out)
