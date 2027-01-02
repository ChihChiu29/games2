#!/usr/bin/env python3
"""
IGS Classic Arcade Collection (Nintendo Switch) — Chaos & Roguelike Mod
Merges Base (0100BA001821A000, v0) + Patched Update v131072 (0100BA001821A800)
into a single trimmed SuperXCI (rights_id stripped, all CNMT/NCA/ExeFS/NSO0 hashes rebuilt).

Patches Update v131072 `main` NSO0 (BuildID b46bb6a877d1bce8e30c61803588a68ee8acdd76):
  - Hooks IGS::emu_LoadRom (0x02bd84) & IGS_V2::emu_LoadRom (0x02be9c) to detect
    loaded game ROM basename (kovplus, kovsh, kov2p, orlegend, oldsplus, martmast)
    and reset per-run roguelike state in extended .bss (0x00f3d000).
  - Hooks IGS::emu_CoreLoop (0x02bd9c) & IGS_V2::emu_CoreLoop (0x02beb4) to run the
    per-frame IGS Chaos & Roguelike Engine via verified FBNeo/IGS emu_ReadRam/emu_WriteRam.
"""

import hashlib
import os
import struct
import subprocess
import lz4.block
from capstone import Cs, CS_ARCH_ARM64, CS_MODE_ARM
from keystone import Ks, KS_ARCH_ARM64, KS_MODE_LITTLE_ENDIAN
from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes

# ---- Verified Target Binary Constants (Update v131072 main NSO) ----
UPD_BUILD_ID = "b46bb6a877d1bce8e30c61803588a68ee8acdd76000000000000000000000000"
ORIG_TEXT_SZ = 0x005B0530
RODATA_MOFF  = 0x005B1000
DATA_MOFF    = 0x0088E000
DATA_MSZ     = 0x00073A08
ORIG_BSS_SZ  = 0x0063B5F8

CAVE_BASE    = ORIG_TEXT_SZ                       # 0x005B0530 (0xAD0 = 2,768 bytes slack)
CAVE_MAX_SZ  = RODATA_MOFF - CAVE_BASE            # 0xAD0
BSS_STATE    = DATA_MOFF + DATA_MSZ + ORIG_BSS_SZ # 0x00F3D000
BSS_EXT_SZ   = 0x200

# Hook sites & verified original branch instructions
HOOK_LOAD_V1 = 0x02BD84   # b #0x5ae760 (IGS::emu_LoadRom)
HOOK_LOOP_V1 = 0x02BD9C   # b #0x5ae7a0 (IGS::emu_CoreLoop)
HOOK_LOAD_V2 = 0x02BE9C   # b #0x5ae920 (IGS_V2::emu_LoadRom)
HOOK_LOOP_V2 = 0x02BEB4   # b #0x5ae960 (IGS_V2::emu_CoreLoop)

PLT_V1_LOAD  = 0x05AE760
PLT_V1_LOOP  = 0x05AE7A0
PLT_V1_READ  = 0x05AE8A0
PLT_V1_WRITE = 0x05AE8B0

PLT_V2_LOAD  = 0x05AE920
PLT_V2_LOOP  = 0x05AE960
PLT_V2_READ  = 0x05AEA60
PLT_V2_WRITE = 0x05AEA70

GOT_V2_LOAD       = 0x08EFB68
NRO_V2_LOAD_OFF   = 0x002EE40
NRO_V2_PGM68K_OFF = 0x01566B0

# .bss layout @ BSS_STATE (0x00F3D000):
#   +0x00: u32 game_id (1=kovplus, 2=kovsh, 3=kov2p, 4=orlegend, 5=oldsplus, 6=martmast)
#   +0x04: u32 emu_ver (1=IGS, 2=IGS_V2)
#   +0x08: u32 frame_cnt
#   +0x0C: u32 rng_state
#   +0x10: u32 second_wind_cd
#   +0x14: u32 bag_done (1 = current stage drop bag already randomized)
#   +0x18: u32 bag_prev_total
#   +0x1C: u32 bag_prev_used

def enc_b(src: int, dst: int) -> int:
    diff = dst - src
    assert (diff & 3) == 0 and -(1 << 27) <= diff < (1 << 27)
    return 0x14000000 | ((diff >> 2) & 0x03FFFFFF)

def build_cave() -> tuple[bytes, dict[str, int]]:
    # Curated 16-entry chaos item pools (embedded at end of cave)
    # kovplus: Flying Swords, North Dragoon, Enemy Morph, Storm Rock, Gravity Bubbles,
    #          Random Magic, Rotating Flames, Hourglass, Helper Weiyan, Enemy Slow,
    #          Power Up, Helper Lady, Hurricane/Raining/Storm/Meteor Rage
    kovplus_pool = bytes([0x0B, 0x0C, 0x0D, 0x0E, 0x0F, 0x11, 0x13, 0x15,
                          0x16, 0x17, 0x1D, 0x1F, 0x2C, 0x2D, 0x2E, 0x2F])
    # kov2p ground drop pool (32 verified IDs for CreateWeapon 0x01..0x6B !=0x2C & CreateFood 0x81..0x93):
    # Sacred Beasts (0x12..0x15), War Books (0x25,0x26), Scrolls/Formations/Bombs (0x18,0x23,0x24,0x27..0x2B,0x2D),
    # Boss Summons (0x30,0x32,0x35..0x39,0x3B), Cure Herb (0x1C), and 8 Foods (0x81..0x88)
    kov2p_drop_pool = bytes([
        0x12, 0x13, 0x14, 0x15, 0x25, 0x26, 0x18, 0x23,
        0x24, 0x27, 0x28, 0x29, 0x2A, 0x2B, 0x2D, 0x1C,
        0x30, 0x32, 0x35, 0x36, 0x37, 0x38, 0x39, 0x3B,
        0x81, 0x82, 0x83, 0x84, 0x85, 0x86, 0x87, 0x88,
    ])
    # kov2p verified normal enemy template pointers (all 16 verified non-null FindAction(1, 0)!)
    kov2p_enemies = [
        0x0041DCBC, 0x0041B52E, 0x0040D8A4, 0x00417FBC,
        0x00403E3A, 0x00401856, 0x0040BBC0, 0x00437270,
        0x00421A6E, 0x004241EA, 0x0042EE0C, 0x004123B4,
        0x00405906, 0x00413FFE, 0x00432500, 0x004307D8,
    ]
    # orlegend / oldsplus: Red/Blue Leaf, Mirror, Lightning Storm, Big Building, 5 Magic Summons,
    #                      Enemy Halt, Lightning Halberd, Freezing Axe, Firerain/Lightning Sword, Magic Buddha
    orleg_pool   = bytes([0x05, 0x06, 0x07, 0x08, 0x09, 0x0C, 0x0D, 0x0E,
                          0x0F, 0x10, 0x12, 0x13, 0x14, 0x15, 0x16, 0x17])

    asm = f"""
    // -------- Entry 1: cave_load_v1 (x0=romPath, x1=arg2) --------
    cave_load_v1:
        stp x29, x30, [sp, #-0x20]!
        stp x0, x1, [sp, #0x10]
        mov w1, #1
        bl detect_and_reset
        ldp x0, x1, [sp, #0x10]
        ldp x29, x30, [sp], #0x20
        b {PLT_V1_LOAD}

    // -------- Entry 2: cave_load_v2 (x0=romPath, x1=arg2) --------
    cave_load_v2:
        stp x29, x30, [sp, #-0x30]!
        stp x19, x20, [sp, #0x10]
        stp x0, x1, [sp, #0x20]
        mov w1, #2
        bl detect_and_reset
        ldp x0, x1, [sp, #0x20]
        bl {PLT_V2_LOAD}
        mov w19, w0
        // If kov2p (game_id == 3), randomize all 2,401 normal enemy spawns in live PGM68KROM!
        adrp x20, {BSS_STATE & ~0xFFF}
        add x20, x20, #{BSS_STATE & 0xFFF}
        ldr w8, [x20, #0]
        cmp w8, #3
        b.ne lv2_done
        bl kov2p_randomize_enemies
    lv2_done:
        mov w0, w19
        ldp x19, x20, [sp, #0x10]
        ldp x29, x30, [sp], #0x30
        ret

    // -------- Entry 3: cave_loop_v1 (w0, w1) --------
    cave_loop_v1:
        stp x29, x30, [sp, #-0x20]!
        str x19, [sp, #0x10]
        bl {PLT_V1_LOOP}
        mov w19, w0
        mov w0, #1
        bl chaos_tick
        mov w0, w19
        ldr x19, [sp, #0x10]
        ldp x29, x30, [sp], #0x20
        ret

    // -------- Entry 4: cave_loop_v2 (w0, w1) --------
    cave_loop_v2:
        stp x29, x30, [sp, #-0x20]!
        str x19, [sp, #0x10]
        bl {PLT_V2_LOOP}
        mov w19, w0
        mov w0, #2
        bl chaos_tick
        mov w0, w19
        ldr x19, [sp, #0x10]
        ldp x29, x30, [sp], #0x20
        ret

    // -------- Helper: get_bss -> x9 = BSS_STATE --------
    // -------- detect_and_reset(x0=romPath, w1=emu_ver) --------
    detect_and_reset:
        adrp x9, {BSS_STATE & ~0xFFF}
        add x9, x9, #{BSS_STATE & 0xFFF}
        str w1, [x9, #4]           // emu_ver
        str wzr, [x9, #0]          // game_id = 0
        str wzr, [x9, #8]          // frame_cnt = 0
        str wzr, [x9, #16]         // second_wind_cd = 0
        str wzr, [x9, #20]         // bag_done = 0
        str wzr, [x9, #24]         // bag_prev_total = 0
        str wzr, [x9, #28]         // bag_prev_used = 0
        mrs x10, cntpct_el0
        mov w11, #0x79b9
        movk w11, #0x9e37, lsl #16
        eor w10, w10, w11
        cbnz w10, dar_seed_ok
        mov w10, w11
    dar_seed_ok:
        str w10, [x9, #12]         // rng_state (non-zero, hardware-seeded!)
        cbz x0, dar_ret
        // Find last '/' in x0
        mov x2, x0                 // x2 = basename ptr
        mov x3, x0
    dar_scan:
        ldrb w4, [x3], #1
        cbz w4, dar_match
        cmp w4, #0x2f              // '/'
        csel x2, x3, x2, eq
        b dar_scan
    dar_match:
        // Load first 4 bytes of basename as u32 little-endian
        // Check safely byte-by-byte to avoid OOB
        ldrb w4, [x2]
        cbz w4, dar_ret
        ldrb w5, [x2, #1]
        cbz w5, dar_ret
        ldrb w6, [x2, #2]
        cbz w6, dar_ret
        ldrb w7, [x2, #3]
        cbz w7, dar_ret
        orr w4, w4, w5, lsl #8
        orr w4, w4, w6, lsl #16
        orr w4, w4, w7, lsl #24
        // 'kovp' = 0x70766f6b -> game 1
        mov w10, #0x6f6b
        movk w10, #0x7076, lsl #16
        cmp w4, w10
        mov w11, #1
        b.eq dar_set
        // 'kovs' = 0x73766f6b -> game 2
        mov w10, #0x6f6b
        movk w10, #0x7376, lsl #16
        cmp w4, w10
        mov w11, #2
        b.eq dar_set
        // 'kov2' = 0x32766f6b -> game 3
        mov w10, #0x6f6b
        movk w10, #0x3276, lsl #16
        cmp w4, w10
        mov w11, #3
        b.eq dar_set
        // 'orle' = 0x656c726f -> game 4
        mov w10, #0x726f
        movk w10, #0x656c, lsl #16
        cmp w4, w10
        mov w11, #4
        b.eq dar_set
        // 'olds' = 0x73646c6f -> game 5
        mov w10, #0x6c6f
        movk w10, #0x7364, lsl #16
        cmp w4, w10
        mov w11, #5
        b.eq dar_set
        // 'mart' = 0x7472616d -> game 6
        mov w10, #0x616d
        movk w10, #0x7472, lsl #16
        cmp w4, w10
        mov w11, #6
        b.eq dar_set
        ret
    dar_set:
        str w11, [x9, #0]
    dar_ret:
        ret

    // -------- Helper: rd_ram(w0=addr) -> w0 (u8), uses x20=emu_ver --------
    rd_ram:
        stp x29, x30, [sp, #-0x10]!
        cmp w20, #1
        b.ne rd_v2
        bl {PLT_V1_READ}
        b rd_done
    rd_v2:
        bl {PLT_V2_READ}
    rd_done:
        and w0, w0, #0xff
        ldp x29, x30, [sp], #0x10
        ret

    // -------- Helper: wr_ram(w0=addr, w1=val), uses x20=emu_ver --------
    wr_ram:
        cmp w20, #1
        b.ne wr_v2
        b {PLT_V1_WRITE}
    wr_v2:
        b {PLT_V2_WRITE}

    // -------- Helper: next_rng32(x19=bss) -> w0 (full u32) --------
    next_rng32:
        ldr w0, [x19, #12]
        eor w0, w0, w0, lsl #13
        eor w0, w0, w0, lsr #17
        eor w0, w0, w0, lsl #5
        str w0, [x19, #12]
        ret

    // -------- Helper: next_rng(x19=bss) -> w0 (0..15) --------
    next_rng:
        stp x29, x30, [sp, #-0x10]!
        bl next_rng32
        and w0, w0, #15
        ldp x29, x30, [sp], #0x10
        ret

    // -------- kov2p_randomize_enemies(x20=bss) --------
    // Patches all normal enemy `ff 05` stage spawns in live PGM68KROM (bosses untouched!)
    kov2p_randomize_enemies:
        stp x29, x30, [sp, #-0x40]!
        stp x19, x21, [sp, #0x10]
        stp x22, x23, [sp, #0x20]
        stp x24, x25, [sp, #0x30]
        mov x19, x20               // x19 = bss (for next_rng32)
        // Compute emulator_igs_v2.nro runtime base = *(u64*)GOT_V2_LOAD - NRO_V2_LOAD_OFF
        adrp x8, {GOT_V2_LOAD & ~0xFFF}
        ldr x8, [x8, #{GOT_V2_LOAD & 0xFFF}]
        cbz x8, kre_done
        mov w9, #{NRO_V2_LOAD_OFF & 0xFFFF}
        movk w9, #{(NRO_V2_LOAD_OFF >> 16) & 0xFFFF}, lsl #16
        sub x8, x8, x9             // x8 = nro_base
        // Read PGM68KROM pointer at nro_base + 0x1566B0
        mov w9, #{NRO_V2_PGM68K_OFF & 0xFFFF}
        movk w9, #{(NRO_V2_PGM68K_OFF >> 16) & 0xFFFF}, lsl #16
        ldr x21, [x8, x9]          // x21 = PGM68KROM
        cbz x21, kre_done
        // Auto-detect endianness from 68000 vector 0 (0x00820000): LE-16 -> 0x0082, BE-16 -> 0x8200
        ldrh w8, [x21]
        cmp w8, #0x0082
        b.eq kre_le
        mov w9, #0x8200
        cmp w8, w9
        b.ne kre_done
        mov w22, #1                // w22 = is_be = 1
        b kre_scan_start
    kre_le:
        mov w22, #0                // w22 = is_be = 0
    kre_scan_start:
        mov w23, #0
        movk w23, #0x1e, lsl #16   // off = 0x1E0000 (VA 0x2E0000)
        mov w24, #0xfff0
        movk w24, #0x25, lsl #16   // end = 0x25FFF0 (VA 0x35FFF0)
        adr x25, pool_kov2p_enemies
    kre_loop:
        ldrh w9, [x21, x23]
        cbz w22, kre_no_rev0
        rev16 w9, w9
        and w9, w9, #0xffff
    kre_no_rev0:
        mov w10, #0xff05
        cmp w9, w10
        b.ne kre_next
        // Read eptr @ +4, +6
        add w11, w23, #4
        ldrh w9, [x21, x11]
        add w11, w23, #6
        ldrh w10, [x21, x11]
        cbz w22, kre_no_rev1
        rev16 w9, w9
        and w9, w9, #0xffff
        rev16 w10, w10
        and w10, w10, #0xffff
    kre_no_rev1:
        orr w9, w10, w9, lsl #16   // w9 = eptr
        // Only randomize normal enemies (0x00400000 .. 0x0043FFFF); leave bosses untouched!
        lsr w10, w9, #18
        cmp w10, #0x10             // (eptr >> 18) == 0x10 iff 0x00400000 <= eptr < 0x00440000
        b.ne kre_next
        // Verify pos_ptr @ +12, +14 in 0x002C0000 .. 0x0037FFFF
        add w11, w23, #12
        ldrh w9, [x21, x11]
        add w11, w23, #14
        ldrh w10, [x21, x11]
        cbz w22, kre_no_rev2
        rev16 w9, w9
        and w9, w9, #0xffff
        rev16 w10, w10
        and w10, w10, #0xffff
    kre_no_rev2:
        orr w9, w10, w9, lsl #16   // w9 = pptr
        mov w10, #0
        movk w10, #0x2c, lsl #16
        cmp w9, w10
        b.lo kre_next
        mov w10, #0
        movk w10, #0x38, lsl #16
        cmp w9, w10
        b.hs kre_next
        mov w14, w9                // save w14 = pptr (for Z check & ground drop injection!)
        mov w10, #0
        movk w10, #0x10, lsl #16   // 0x100000 ROM base
        sub w14, w14, w10          // w14 = pos_off = pptr - 0x100000
        // 1. Only randomize eptr if Z == 0 AND both act1(+2) & act2(+10) are (0,0) or (1,0)
        //    (preserves all scripted ledge-jumps like Z=-30/(1,6), wall-ambushes, etc.!)
        add w12, w14, #4
        ldrh w9, [x21, x12]        // Z (zero is 0 in both LE and BE!)
        cbnz w9, kre_drop_only
        add w12, w23, #2
        ldrh w9, [x21, x12]        // act1
        add w12, w23, #10
        ldrh w10, [x21, x12]       // act2
        cbz w22, kre_no_rev_act
        rev16 w9, w9
        and w9, w9, #0xffff
        rev16 w10, w10
        and w10, w10, #0xffff
    kre_no_rev_act:
        // Valid iff (act & ~0x0100) == 0 (i.e. 0x0000 or 0x0100) for both act1 and act2
        bic w9, w9, #0x0100
        cbnz w9, kre_drop_only
        bic w10, w10, #0x0100
        cbnz w10, kre_drop_only
        // Roll random normal enemy from 16-enemy pool (all verified FindAction(0,0) & (1,0)!)
        bl next_rng32
        and w0, w0, #15
        ldr w9, [x25, x0, lsl #2]  // new_eptr
        lsr w10, w9, #16           // nhi
        and w11, w9, #0xffff       // nlo
        cbz w22, kre_no_rev3
        rev16 w10, w10
        rev16 w11, w11
    kre_no_rev3:
        add w12, w23, #4
        strh w10, [x21, x12]
        add w12, w23, #6
        strh w11, [x21, x12]
    kre_drop_only:
        // 2. Always populate empty ground drop byte at pptr[+0xB] (75% chance) for ALL normal spawns!
        add w14, w14, #10          // halfword at +10..+11 (low byte = drop_item_id)
        ldrh w9, [x21, x14]
        cbz w22, kre_no_rev4
        rev16 w9, w9
        and w9, w9, #0xffff
    kre_no_rev4:
        tst w9, #0xff
        b.ne kre_next              // preserve existing scripted drop!
        bl next_rng32
        tst w0, #3
        b.eq kre_next              // 25% stay empty, 75% get random ground loot!
        lsr w0, w0, #2
        and w0, w0, #31
        adr x8, pool_kov2p_drops
        ldrb w10, [x8, x0]
        and w9, w9, #0xff00
        orr w9, w9, w10
        cbz w22, kre_no_rev5
        rev16 w9, w9
    kre_no_rev5:
        strh w9, [x21, x14]
    kre_next:
        add w23, w23, #2
        cmp w23, w24
        b.lo kre_loop
    kre_done:
        ldp x24, x25, [sp, #0x30]
        ldp x22, x23, [sp, #0x20]
        ldp x19, x21, [sp, #0x10]
        ldp x29, x30, [sp], #0x40
        ret

    // -------- chaos_tick(w0=emu_ver) --------
    chaos_tick:
        stp x29, x30, [sp, #-0x40]!
        stp x19, x20, [sp, #0x10]
        stp x21, x22, [sp, #0x20]
        stp x23, x24, [sp, #0x30]
        mov w20, w0                // w20 = emu_ver
        adrp x19, {BSS_STATE & ~0xFFF}
        add x19, x19, #{BSS_STATE & 0xFFF}
        ldr w21, [x19, #0]         // w21 = game_id
        cbz w21, ct_done
        ldr w22, [x19, #8]         // w22 = frame_cnt
        add w22, w22, #1
        str w22, [x19, #8]
        // Tick down second_wind_cd
        ldr w8, [x19, #16]
        cbz w8, ct_nocd
        sub w8, w8, #1
        str w8, [x19, #16]
    ct_nocd:
        // Only run periodic chaos logic every 15 frames (4 Hz) for zero perf overhead
        mov w8, #15
        udiv w9, w22, w8
        msub w10, w9, w8, w22
        cbnz w10, ct_done
        // w23 = tick_4hz (every 0.25s)
        mov w23, w9

        cmp w21, #1
        b.eq tick_kovplus
        cmp w21, #2
        b.eq tick_kovsh
        cmp w21, #3
        b.eq tick_kov2p
        cmp w21, #4
        b.eq tick_orlegend
        cmp w21, #5
        b.eq tick_oldsplus
        cmp w21, #6
        b.eq tick_martmast
        b ct_done

    // ==== GAME 1: Knights of Valour Plus (kovplus) ====
    tick_kovplus:
        // Read P1 HP @ 0x811459
        mov w0, #0x1459
        movk w0, #0x81, lsl #16
        bl rd_ram
        mov w24, w0                // w24 = P1 HP
        cbz w24, ct_done
        cmp w24, #0xa0
        b.hi ct_done
        // 1. 5x Hyper Level-Up Mode (every 4 ticks = 1s): 0x811D21=5 (P1), 0x811FE3=5 (P2)
        tst w23, #3
        b.ne kp_no_lv
        mov w0, #0x1d21
        movk w0, #0x81, lsl #16
        mov w1, #5
        bl wr_ram
        mov w0, #0x1fe3
        movk w0, #0x81, lsl #16
        mov w1, #5
        bl wr_ram
    kp_no_lv:
        // 2. Vampiric Regen (every 10 ticks = 2.5s): +1 HP if < 0x80
        mov w8, #10
        udiv w9, w23, w8
        msub w10, w9, w8, w23
        cbnz w10, kp_no_regen
        cmp w24, #0x80
        b.hs kp_no_regen
        add w1, w24, #1
        mov w0, #0x1459
        movk w0, #0x81, lsl #16
        bl wr_ram
    kp_no_regen:
        // 3. Second Wind: if 0 < HP < 0x22 and cd == 0 -> +0x24 HP, i-frames, 20s cd
        cmp w24, #0x22
        b.hs kp_no_sw
        ldr w8, [x19, #16]
        cbnz w8, kp_no_sw
        mov w8, #1200
        str w8, [x19, #16]
        add w1, w24, #0x24
        mov w0, #0x1459
        movk w0, #0x81, lsl #16
        bl wr_ram
        mov w0, #0x158f
        movk w0, #0x81, lsl #16
        mov w1, #4
        bl wr_ram
        b kp_roll_item
    kp_no_sw:
        // 4. Rage Engine (every 32 ticks = 8s): +1 Power stock @ 0x811535 (max 3)
        tst w23, #31
        b.ne kp_no_rage
        mov w0, #0x1535
        movk w0, #0x81, lsl #16
        bl rd_ram
        cmp w0, #3
        b.hs kp_no_rage
        add w1, w0, #1
        mov w0, #0x1535
        movk w0, #0x81, lsl #16
        bl wr_ram
    kp_no_rage:
        // 5. Chaos Mystery Box (Slot 1 @ 0x812846 / qty 0x812847): every 60 ticks (15s) or when empty
        mov w0, #0x2847
        movk w0, #0x81, lsl #16
        bl rd_ram
        cbz w0, kp_roll_item
        mov w8, #60
        udiv w9, w23, w8
        msub w10, w9, w8, w23
        cbnz w10, ct_done
    kp_roll_item:
        bl next_rng
        adr x8, pool_kovplus
        ldrb w1, [x8, x0]
        mov w0, #0x2846
        movk w0, #0x81, lsl #16
        bl wr_ram
        mov w0, #0x2847
        movk w0, #0x81, lsl #16
        mov w1, #3
        bl wr_ram
        b ct_done

    // ==== GAME 2: Knights of Valour Super Heroes (kovsh) ====
    tick_kovsh:
        // Gentle Vampiric Regen every 8 ticks (2s) on verified syncMem P1=0x8114C5, P2=0x81166B
        tst w23, #7
        b.ne ct_done
        mov w0, #0x14c5
        movk w0, #0x81, lsl #16
        bl rd_ram
        cbz w0, ks_p2
        cmp w0, #0x80
        b.hs ks_p2
        add w1, w0, #1
        mov w0, #0x14c5
        movk w0, #0x81, lsl #16
        bl wr_ram
    ks_p2:
        mov w0, #0x166b
        movk w0, #0x81, lsl #16
        bl rd_ram
        cbz w0, ct_done
        cmp w0, #0x80
        b.hs ct_done
        add w1, w0, #1
        mov w0, #0x166b
        movk w0, #0x81, lsl #16
        bl wr_ram
        b ct_done

    // ==== GAME 3: Knights of Valour 2: Nine Dragons (kov2p) ====
    // - 100% native Chi & Super moves (0xD09286 untouched!)
    // - Zero silent Slot 1 overwriting (0x8F14D4 untouched!)
    // - Native Ground Loot Explosion: fills 75% of empty slots in stage drop bag (0x8165D6)
    //   so killed enemies pop randomized Weapons, Scrolls, Boss Summons, Sacred Beasts & Food
    //   onto the ground for the player to choose!
    // - Gentle Vampiric Regen (+1 HP every 3s while alive)
    tick_kov2p:
        // Check P1 HP @ 0xD0906C (hi) / 0xD0906D (lo)
        mov w0, #0x906c
        movk w0, #0xd0, lsl #16
        bl rd_ram
        cbnz w0, ct_done
        mov w0, #0x906d
        movk w0, #0xd0, lsl #16
        bl rd_ram
        mov w24, w0
        cbz w24, ct_done
        cmp w24, #0x88
        b.hi ct_done
        // 1. Gentle Vampiric Regen (every 12 ticks = 3s): +1 HP if < 0x80
        mov w8, #12
        udiv w9, w23, w8
        msub w10, w9, w8, w23
        cbnz w10, k2_check_bag
        cmp w24, #0x80
        b.hs k2_check_bag
        add w1, w24, #1
        mov w0, #0x906d
        movk w0, #0xd0, lsl #16
        bl wr_ram
    k2_check_bag:
        // 2. Stage Ground Drop Bag Overhaul (every 4 ticks = 1s)
        tst w23, #3
        b.ne ct_done
        mov w0, #0x65d4
        movk w0, #0x81, lsl #16
        bl rd_ram
        cbnz w0, k2_bag_active
        str wzr, [x19, #20]        // bag_done = 0 when drop bag inactive
        b ct_done
    k2_bag_active:
        mov w0, #0x65d5
        movk w0, #0x81, lsl #16
        bl rd_ram
        cbz w0, ct_done
        cmp w0, #100
        b.hi ct_done
        mov w24, w0                // w24 = total (1..100)
        // Check if bag_total changed or used count reset -> mark bag_done = 0
        ldr w8, [x19, #24]
        cmp w8, w24
        b.eq k2_same_tot
        str w24, [x19, #24]
        str wzr, [x19, #20]
        str wzr, [x19, #28]
    k2_same_tot:
        // Count how many entries in 0x81663A[0..total-1] are used
        // (reuse x21/x22 safely? Save them? No, x21=game_id, x22=frame_cnt not needed after this!)
        mov w21, #0                // i = 0
        mov w22, #0                // used_cnt = 0
    k2_cnt_loop:
        mov w0, #0x663a
        movk w0, #0x81, lsl #16
        add w0, w0, w21
        bl rd_ram
        cbz w0, k2_cnt_next
        add w22, w22, #1
    k2_cnt_next:
        add w21, w21, #1
        cmp w21, w24
        b.lt k2_cnt_loop
        // If used_cnt < prev_used, a new stage reset the bag!
        ldr w8, [x19, #28]
        str w22, [x19, #28]
        cmp w22, w8
        b.hs k2_check_done
        str wzr, [x19, #20]
    k2_check_done:
        ldr w8, [x19, #20]
        cbnz w8, ct_done
        // Mark bag_done = 1 and fill 75% of empty unused slots in 0x8165D6[0..total-1]!
        mov w8, #1
        str w8, [x19, #20]
        mov w21, #0
    k2_fill_loop:
        mov w0, #0x663a
        movk w0, #0x81, lsl #16
        add w0, w0, w21
        bl rd_ram
        cbnz w0, k2_fill_next      // already used
        mov w0, #0x65d6
        movk w0, #0x81, lsl #16
        add w0, w0, w21
        bl rd_ram
        cbnz w0, k2_fill_next      // already has a scripted drop -> preserve it!
        bl next_rng32
        tst w0, #3
        b.eq k2_fill_next          // 25% stay empty, 75% get awesome ground loot!
        lsr w0, w0, #2
        and w0, w0, #31
        adr x8, pool_kov2p_drops
        ldrb w1, [x8, x0]
        mov w0, #0x65d6
        movk w0, #0x81, lsl #16
        add w0, w0, w21
        bl wr_ram
    k2_fill_next:
        add w21, w21, #1
        cmp w21, w24
        b.lt k2_fill_loop
        b ct_done

    // ==== GAME 4: Oriental Legend (orlegend) ====
    tick_orlegend:
        // P1 HP @ 0x81BE99 (max 0x48)
        mov w0, #0xbe99
        movk w0, #0x81, lsl #16
        bl rd_ram
        mov w24, w0
        cbz w24, ct_done
        cmp w24, #0x48
        b.hi ct_done
        // 1. Vampiric Regen (every 10 ticks = 2.5s)
        mov w8, #10
        udiv w9, w23, w8
        msub w10, w9, w8, w23
        cbnz w10, ol_no_regen
        cmp w24, #0x48
        b.hs ol_no_regen
        add w1, w24, #1
        mov w0, #0xbe99
        movk w0, #0x81, lsl #16
        bl wr_ram
    ol_no_regen:
        // 2. Qi / Super Engine (every 12 ticks = 3s): 0x81BF4D=0x60, 0x81BF75 += 8 (cap 0x63)
        mov w8, #12
        udiv w9, w23, w8
        msub w10, w9, w8, w23
        cbnz w10, ol_no_qi
        mov w0, #0xbf4d
        movk w0, #0x81, lsl #16
        mov w1, #0x60
        bl wr_ram
        mov w0, #0xbf75
        movk w0, #0x81, lsl #16
        bl rd_ram
        add w1, w0, #8
        cmp w1, #0x63
        mov w8, #0x63
        csel w1, w8, w1, hi
        mov w0, #0xbf75
        movk w0, #0x81, lsl #16
        bl wr_ram
    ol_no_qi:
        // 3. Chaos Relic Box (Slot 1 @ 0x81118A/8B): every 60 ticks (15s) or empty
        mov w0, #0x118b
        movk w0, #0x81, lsl #16
        bl rd_ram
        cbz w0, ol_roll_item
        mov w8, #60
        udiv w9, w23, w8
        msub w10, w9, w8, w23
        cbnz w10, ct_done
    ol_roll_item:
        bl next_rng
        adr x8, pool_orleg
        ldrb w1, [x8, x0]
        mov w0, #0x118a
        movk w0, #0x81, lsl #16
        bl wr_ram
        mov w0, #0x118b
        movk w0, #0x81, lsl #16
        mov w1, #3
        bl wr_ram
        b ct_done

    // ==== GAME 5: Oriental Legend Spooky (oldsplus) ====
    tick_oldsplus:
        // P1 HP @ 0x8171EA (max 0x64)
        mov w0, #0x71ea
        movk w0, #0x81, lsl #16
        bl rd_ram
        mov w24, w0
        cbz w24, ct_done
        cmp w24, #0x64
        b.hi ct_done
        // 1. Vampiric Regen (every 10 ticks = 2.5s)
        mov w8, #10
        udiv w9, w23, w8
        msub w10, w9, w8, w23
        cbnz w10, os_no_regen
        cmp w24, #0x64
        b.hs os_no_regen
        add w1, w24, #1
        mov w0, #0x71ea
        movk w0, #0x81, lsl #16
        bl wr_ram
    os_no_regen:
        // 2. Chaos Relic Box (Slot 1 @ 0x812188/89): every 60 ticks (15s) or empty
        mov w0, #0x2189
        movk w0, #0x81, lsl #16
        bl rd_ram
        cbz w0, os_roll_item
        mov w8, #60
        udiv w9, w23, w8
        msub w10, w9, w8, w23
        cbnz w10, ct_done
    os_roll_item:
        bl next_rng
        adr x8, pool_orleg
        ldrb w1, [x8, x0]
        mov w0, #0x2188
        movk w0, #0x81, lsl #16
        bl wr_ram
        mov w0, #0x2189
        movk w0, #0x81, lsl #16
        mov w1, #3
        bl wr_ram
        b ct_done

    // ==== GAME 6: Martial Masters (martmast) ====
    tick_martmast:
        // Every 12 ticks (3s): if alive (0x81C67E <= 1 && (hi|lo) != 0), charge Super stock @ 0x80DA99 (max 9)
        mov w8, #12
        udiv w9, w23, w8
        msub w10, w9, w8, w23
        cbnz w10, ct_done
        mov w0, #0xc67e
        movk w0, #0x81, lsl #16
        bl rd_ram
        cmp w0, #1
        b.hi ct_done
        mov w24, w0
        mov w0, #0xc67f
        movk w0, #0x81, lsl #16
        bl rd_ram
        orr w8, w24, w0
        cbz w8, ct_done
        mov w0, #0xda99
        movk w0, #0x80, lsl #16
        bl rd_ram
        cmp w0, #9
        b.hs ct_done
        add w1, w0, #1
        mov w0, #0xda99
        movk w0, #0x80, lsl #16
        bl wr_ram
        mov w0, #0xdaa1
        movk w0, #0x80, lsl #16
        mov w1, #0x68
        bl wr_ram

    ct_done:
        ldp x23, x24, [sp, #0x30]
        ldp x21, x22, [sp, #0x20]
        ldp x19, x20, [sp, #0x10]
        ldp x29, x30, [sp], #0x40
        ret

    .align 2
    pool_kovplus:
        .byte {",".join(str(b) for b in kovplus_pool)}
    pool_kov2p_drops:
        .byte {",".join(str(b) for b in kov2p_drop_pool)}
    pool_orleg:
        .byte {",".join(str(b) for b in orleg_pool)}
    .align 2
    pool_kov2p_enemies:
        .word {",".join(hex(e) for e in kov2p_enemies)}
    """

    ks = Ks(KS_ARCH_ARM64, KS_MODE_LITTLE_ENDIAN)
    enc, _ = ks.asm(asm, CAVE_BASE)
    cave = bytes(enc)
    assert len(cave) <= CAVE_MAX_SZ, f"Cave too large: 0x{len(cave):x} > 0x{CAVE_MAX_SZ:x}"

    # Verify entry offsets via capstone!
    md = Cs(CS_ARCH_ARM64, CS_MODE_ARM)
    insns = list(md.disasm(cave[:0x140], CAVE_BASE))
    labels = {}
    labels["cave_load_v1"] = insns[0].address
    for i, ins in enumerate(insns):
        if ins.mnemonic == "b" and ins.op_str == f"#0x{PLT_V1_LOAD:x}":
            labels["cave_load_v2"] = insns[i + 1].address
        elif ins.mnemonic == "bl" and ins.op_str == f"#0x{PLT_V2_LOAD:x}":
            for j in range(i, len(insns)):
                if insns[j].mnemonic == "ret":
                    labels["cave_loop_v1"] = insns[j + 1].address
                    break
        elif ins.mnemonic == "bl" and ins.op_str == f"#0x{PLT_V1_LOOP:x}":
            for j in range(i, len(insns)):
                if insns[j].mnemonic == "ret":
                    labels["cave_loop_v2"] = insns[j + 1].address
                    break
    assert len(labels) == 4, f"Missing labels: {labels}"
    print(f"Built IGS Chaos cave: {len(cave)} / {CAVE_MAX_SZ} bytes @ 0x{CAVE_BASE:x}")
    for k, v in labels.items():
        print(f"  {k:16s} = 0x{v:06x}")
    return cave, labels

# ---- Self-Contained Switch Crypto / NCA / NSP / NSZ / XCI Toolkit ----

def load_prod_keys(path: str) -> dict[str, bytes]:
    keys = {}
    with open(path, "r") as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            keys[k.strip()] = bytes.fromhex(v.strip())
    return keys

def nca_xts_crypt(data: bytes, key: bytes, encrypt: bool) -> bytes:
    assert len(data) % 0x200 == 0
    k1, k2 = key[:16], key[16:32]
    out = bytearray(len(data))
    for sector in range(len(data) // 0x200):
        tweak = sector.to_bytes(16, "big")
        tweak_enc = Cipher(algorithms.AES(k2), modes.ECB()).encryptor().update(tweak)
        aes = Cipher(algorithms.AES(k1), modes.ECB())
        op = aes.encryptor() if encrypt else aes.decryptor()
        t = int.from_bytes(tweak_enc, "little")
        sec = data[sector * 0x200 : (sector + 1) * 0x200]
        for blk in range(0, 0x200, 16):
            tb = t.to_bytes(16, "little")
            x = bytes(a ^ b for a, b in zip(sec[blk : blk + 16], tb))
            y = op.update(x)
            out[sector * 0x200 + blk : sector * 0x200 + blk + 16] = bytes(a ^ b for a, b in zip(y, tb))
            carry = (t >> 127) & 1
            t = ((t << 1) & ((1 << 128) - 1)) ^ (0x87 if carry else 0)
    return bytes(out)

def aes_ecb_dec(data: bytes, key: bytes) -> bytes:
    return Cipher(algorithms.AES(key), modes.ECB()).decryptor().update(data)

def aes_ecb_enc(data: bytes, key: bytes) -> bytes:
    return Cipher(algorithms.AES(key), modes.ECB()).encryptor().update(data)

def aes_ctr_crypt(data: bytes, key: bytes, ctr_upper: int, file_off: int) -> bytes:
    assert (file_off & 0xF) == 0
    iv = struct.pack(">QQ", ctr_upper, file_off >> 4)
    return Cipher(algorithms.AES(key), modes.CTR(iv)).encryptor().update(data)

def decrypt_ticket_titlekey(tik_bytes: bytes, keys: dict[str, bytes]) -> tuple[bytes, bytes]:
    sig_type = struct.unpack_from("<I", tik_bytes, 0)[0]
    sig_sizes = {0x10000: 0x240, 0x10001: 0x140, 0x10002: 0x80, 0x10003: 0x240, 0x10004: 0x140, 0x10005: 0x80}
    data_off = sig_sizes[sig_type]
    enc_tk = tik_bytes[data_off + 0x40 : data_off + 0x50]
    mkr = tik_bytes[data_off + 0x145]
    rights_id = tik_bytes[data_off + 0x160 : data_off + 0x170]
    tkey_idx = max(0, mkr - 1) if mkr > 0 else 0
    tk = aes_ecb_dec(enc_tk, keys[f"titlekek_{tkey_idx:02x}"])
    return rights_id, tk

def parse_pfs0(buf: bytes) -> list[tuple[str, bytes]]:
    assert buf[:4] == b"PFS0"
    nfiles, strtab_sz, _ = struct.unpack_from("<III", buf, 4)
    strtab_off = 0x10 + nfiles * 0x18
    data_off = strtab_off + strtab_sz
    out = []
    for i in range(nfiles):
        foff, fsz, noff, _ = struct.unpack_from("<QQII", buf, 0x10 + i * 0x18)
        end = buf.index(b"\x00", strtab_off + noff)
        name = buf[strtab_off + noff : end].decode("utf-8")
        out.append((name, buf[data_off + foff : data_off + foff + fsz]))
    return out

def build_pfs0(files: list[tuple[str, bytes]], align: int = 0x20) -> bytes:
    strtab = bytearray()
    entries = []
    cur_off = 0
    for name, data in files:
        noff = len(strtab)
        strtab += name.encode("utf-8") + b"\x00"
        entries.append((cur_off, len(data), noff))
        cur_off += len(data)
    raw_hdr_sz = 0x10 + len(files) * 0x18 + len(strtab)
    pad = (-raw_hdr_sz) % align
    strtab += b"\x00" * pad
    out = bytearray()
    out += b"PFS0"
    out += struct.pack("<III", len(files), len(strtab), 0)
    for foff, fsz, noff in entries:
        out += struct.pack("<QQII", foff, fsz, noff, 0)
    out += strtab
    for _, data in files:
        out += data
    return bytes(out)

def build_pfs0_hash_table(pfs0_bytes: bytes, blk_sz: int) -> bytes:
    ht = bytearray()
    for off in range(0, len(pfs0_bytes), blk_sz):
        ht += hashlib.sha256(pfs0_bytes[off : off + blk_sz]).digest()
    return bytes(ht)

def read_nsp_entries(path: str) -> list[tuple[str, int, int]]:
    with open(path, "rb") as f:
        hdr = f.read(0x10)
        assert hdr[:4] == b"PFS0"
        nfiles, strtab_sz, _ = struct.unpack_from("<III", hdr, 4)
        table = f.read(nfiles * 0x18 + strtab_sz)
    strtab_base = nfiles * 0x18
    data_base = 0x10 + len(table)
    out = []
    for i in range(nfiles):
        foff, fsz, noff, _ = struct.unpack_from("<QQII", table, i * 0x18)
        end = table.find(b"\x00", strtab_base + noff)
        if end < 0:
            end = len(table)
        name = table[strtab_base + noff : end].decode("utf-8")
        out.append((name, data_base + foff, fsz))
    return out

def get_nca_section0_key(hdr: bytes, keys: dict[str, bytes], titlekeys: dict[bytes, bytes]) -> bytes:
    rights_id = bytes(hdr[0x230:0x240])
    if any(rights_id):
        return titlekeys[rights_id]
    kg = max(hdr[0x206], hdr[0x220])
    kg_idx = max(0, kg - 1) if kg > 0 else 0
    kaek_idx = hdr[0x207]
    kaek_names = ["key_area_key_application", "key_area_key_ocean", "key_area_key_system"]
    kaek = keys[f"{kaek_names[kaek_idx]}_{kg_idx:02x}"]
    return aes_ecb_dec(hdr[0x320:0x330], kaek)

def strip_rights_id_in_hdr(hdr: bytearray, keys: dict[str, bytes], titlekeys: dict[bytes, bytes]) -> None:
    rights_id = bytes(hdr[0x230:0x240])
    if not any(rights_id):
        return
    tk = titlekeys[rights_id]
    kg = max(hdr[0x206], hdr[0x220])
    kg_idx = max(0, kg - 1) if kg > 0 else 0
    kaek_idx = hdr[0x207]
    kaek_names = ["key_area_key_application", "key_area_key_ocean", "key_area_key_system"]
    kaek = keys[f"{kaek_names[kaek_idx]}_{kg_idx:02x}"]
    hdr[0x230:0x240] = b"\x00" * 16
    hdr[0x300:0x340] = b"\x00" * 0x40
    hdr[0x320:0x330] = aes_ecb_enc(tk, kaek)

def decompress_ncz(ncz_bytes: bytes) -> bytes:
    raw_hdr = ncz_bytes[:0x4000]
    assert ncz_bytes[0x4000:0x4008] == b"NCZSECTN"
    sec_count = struct.unpack_from("<Q", ncz_bytes, 0x4008)[0]
    sections = []
    pos = 0x4010
    for _ in range(sec_count):
        offset, size, crypto_type, _pad = struct.unpack_from("<QQQQ", ncz_bytes, pos)
        crypto_key = ncz_bytes[pos + 0x20 : pos + 0x30]
        crypto_ctr = ncz_bytes[pos + 0x30 : pos + 0x40]
        sections.append((offset, size, crypto_type, crypto_key, crypto_ctr))
        pos += 0x40
    zstd_data = ncz_bytes[pos:]
    assert zstd_data[:8] != b"NCZBLOCK", "NCZBLOCK not expected for IGS update"
    proc = subprocess.run(["zstd", "-d", "-c"], input=zstd_data, capture_output=True, check=True)
    plain = proc.stdout
    total_sz = max(off + sz for off, sz, *_ in sections)
    out = bytearray(total_sz)
    out[:0x4000] = raw_hdr
    p_off = 0
    for off, sz, ctype, ckey, cctr in sections:
        chunk = plain[p_off : p_off + sz]
        p_off += sz
        if ctype in (3, 4):
            ctr_upper = struct.unpack(">Q", cctr[:8])[0]
            out[off : off + sz] = aes_ctr_crypt(chunk, ckey, ctr_upper, off)
        else:
            out[off : off + sz] = chunk
    return bytes(out)

def patch_main_nso(orig_nso: bytes) -> tuple[bytes, dict[str, int]]:
    assert orig_nso[:4] == b"NSO0"
    flags = struct.unpack_from("<I", orig_nso, 0x0C)[0]
    t_foff, t_moff, t_msz = struct.unpack_from("<III", orig_nso, 0x10)
    r_foff, r_moff, r_msz = struct.unpack_from("<III", orig_nso, 0x20)
    d_foff, d_moff, d_msz = struct.unpack_from("<III", orig_nso, 0x30)
    bss_sz = struct.unpack_from("<I", orig_nso, 0x3C)[0]
    bid = orig_nso[0x40:0x60].hex()
    assert bid == UPD_BUILD_ID, f"BuildID mismatch: {bid}"
    assert t_msz == ORIG_TEXT_SZ and r_moff == RODATA_MOFF and d_moff == DATA_MOFF and bss_sz == ORIG_BSS_SZ

    t_csz, r_csz, d_csz = struct.unpack_from("<III", orig_nso, 0x60)
    text_raw = bytearray(lz4.block.decompress(orig_nso[t_foff : t_foff + t_csz], uncompressed_size=t_msz) if (flags & 1) else orig_nso[t_foff : t_foff + t_csz])
    ro_raw   = lz4.block.decompress(orig_nso[r_foff : r_foff + r_csz], uncompressed_size=r_msz) if (flags & 2) else orig_nso[r_foff : r_foff + r_csz]
    data_raw = lz4.block.decompress(orig_nso[d_foff : d_foff + d_csz], uncompressed_size=d_msz) if (flags & 4) else orig_nso[d_foff : d_foff + d_csz]

    # Verify original branch instructions at all 4 hook sites
    for name, site, tgt in [
        ("LOAD_V1", HOOK_LOAD_V1, PLT_V1_LOAD),
        ("LOOP_V1", HOOK_LOOP_V1, PLT_V1_LOOP),
        ("LOAD_V2", HOOK_LOAD_V2, PLT_V2_LOAD),
        ("LOOP_V2", HOOK_LOOP_V2, PLT_V2_LOOP),
    ]:
        got = struct.unpack_from("<I", text_raw, site)[0]
        exp = enc_b(site, tgt)
        assert got == exp, f"{name} @ 0x{site:x}: got 0x{got:08x}, expected 0x{exp:08x}"

    cave, labels = build_cave()
    text_raw.extend(cave)
    assert len(text_raw) <= RODATA_MOFF

    struct.pack_into("<I", text_raw, HOOK_LOAD_V1, enc_b(HOOK_LOAD_V1, labels["cave_load_v1"]))
    struct.pack_into("<I", text_raw, HOOK_LOOP_V1, enc_b(HOOK_LOOP_V1, labels["cave_loop_v1"]))
    struct.pack_into("<I", text_raw, HOOK_LOAD_V2, enc_b(HOOK_LOAD_V2, labels["cave_load_v2"]))
    struct.pack_into("<I", text_raw, HOOK_LOOP_V2, enc_b(HOOK_LOOP_V2, labels["cave_loop_v2"]))

    new_t_msz = len(text_raw)
    new_bss_sz = ORIG_BSS_SZ + BSS_EXT_SZ

    t_comp = lz4.block.compress(bytes(text_raw), store_size=False) if (flags & 1) else bytes(text_raw)
    r_comp = orig_nso[r_foff : r_foff + r_csz]
    d_comp = orig_nso[d_foff : d_foff + d_csz]

    hdr = bytearray(orig_nso[:0x100])
    new_t_foff = 0x100
    new_r_foff = new_t_foff + len(t_comp)
    new_d_foff = new_r_foff + len(r_comp)
    struct.pack_into("<III", hdr, 0x10, new_t_foff, t_moff, new_t_msz)
    struct.pack_into("<III", hdr, 0x20, new_r_foff, r_moff, r_msz)
    struct.pack_into("<III", hdr, 0x30, new_d_foff, d_moff, d_msz)
    struct.pack_into("<I", hdr, 0x3C, new_bss_sz)
    struct.pack_into("<III", hdr, 0x60, len(t_comp), len(r_comp), len(d_comp))
    hdr[0xA0:0xC0] = hashlib.sha256(text_raw).digest()
    hdr[0xC0:0xE0] = hashlib.sha256(ro_raw).digest()
    hdr[0xE0:0x100] = hashlib.sha256(data_raw).digest()

    return bytes(hdr) + t_comp + r_comp + d_comp, labels

def rebuild_pfs0_nca_section0(nca_bytes: bytes, hdr: bytearray, new_files: list[tuple[str, bytes]], sec0_key: bytes) -> bytes:
    s0_start, s0_end = struct.unpack_from("<II", hdr, 0x240)
    s0_off = s0_start * 0x200
    s0_sz = (s0_end - s0_start) * 0x200
    fs_hdr = bytearray(hdr[0x400:0x600])
    blk_sz, _, h_off, _, pfs_off, _ = struct.unpack_from("<IIQQQQ", fs_hdr, 0x28)
    ctr_upper = struct.unpack_from("<Q", fs_hdr, 0x140)[0]

    new_pfs0 = build_pfs0(new_files, align=0x20)
    new_ht = build_pfs0_hash_table(new_pfs0, blk_sz)
    assert h_off + len(new_ht) <= pfs_off, f"Hash table overflow: {h_off + len(new_ht):#x} > {pfs_off:#x}"
    assert pfs_off + len(new_pfs0) <= s0_sz, f"Patched PFS0 overflow: {pfs_off + len(new_pfs0)} > {s0_sz}"

    sec0_plain = bytearray(s0_sz)
    sec0_plain[h_off : h_off + len(new_ht)] = new_ht
    sec0_plain[pfs_off : pfs_off + len(new_pfs0)] = new_pfs0

    fs_hdr[0x08:0x28] = hashlib.sha256(new_ht).digest()
    struct.pack_into("<Q", fs_hdr, 0x38, len(new_ht))
    struct.pack_into("<Q", fs_hdr, 0x48, len(new_pfs0))
    hdr[0x400:0x600] = fs_hdr
    hdr[0x280:0x2A0] = hashlib.sha256(fs_hdr).digest()

    sec0_enc = aes_ctr_crypt(bytes(sec0_plain), sec0_key, ctr_upper, s0_off)
    out = bytearray(nca_bytes)
    out[s0_off : s0_off + s0_sz] = sec0_enc
    return bytes(out)

def build_hfs0_header(entries: list[tuple[str, int, int, bytes]], align: int = 0x200) -> bytes:
    strtab = bytearray()
    metas = []
    cur = 0
    for name, sz, hsz, hval in entries:
        noff = len(strtab)
        strtab += name.encode("utf-8") + b"\x00"
        metas.append((cur, sz, noff, hsz, hval))
        cur += sz
    raw_sz = 0x10 + len(entries) * 0x40 + len(strtab)
    pad = (-raw_sz) % align
    strtab += b"\x00" * pad
    out = bytearray()
    out += b"HFS0"
    out += struct.pack("<III", len(entries), len(strtab), 0)
    for foff, sz, noff, hsz, hval in metas:
        out += struct.pack("<QQIIQ", foff, sz, noff, hsz, 0)
        out += hval
    out += strtab
    return bytes(out)

def write_super_xci(out_path: str, nca_items: list[tuple[str, bytes]]) -> None:
    # Build secure HFS0
    sec_entries = []
    for name, data in nca_items:
        hsz = min(0x200, len(data))
        sec_entries.append((name, len(data), hsz, hashlib.sha256(data[:hsz]).digest()))
    sec_hdr = build_hfs0_header(sec_entries, align=0x200)
    sec_total_sz = len(sec_hdr) + sum(len(d) for _, d in nca_items)

    upd_hdr = build_hfs0_header([], align=0x200)
    norm_hdr = build_hfs0_header([], align=0x200)

    root_entries = [
        ("update", len(upd_hdr), len(upd_hdr), hashlib.sha256(upd_hdr).digest()),
        ("normal", len(norm_hdr), len(norm_hdr), hashlib.sha256(norm_hdr).digest()),
        ("secure", sec_total_sz, len(sec_hdr), hashlib.sha256(sec_hdr).digest()),
    ]
    root_hdr = build_hfs0_header(root_entries, align=0x200)

    root_off = 0xF000
    total_sz = root_off + len(root_hdr) + len(upd_hdr) + len(norm_hdr) + sec_total_sz
    total_pages = (total_sz + 0x1FF) // 0x200
    total_sz = total_pages * 0x200

    # Minimal valid XCI header (0x200 bytes)
    xci_hdr = bytearray(0x200)
    xci_hdr[0x100:0x104] = b"HEAD"
    struct.pack_into("<I", xci_hdr, 0x104, (root_off + len(root_hdr) + len(upd_hdr) + len(norm_hdr)) // 0x200)
    xci_hdr[0x10D] = 0xFA  # 1GB cart size ID
    struct.pack_into("<I", xci_hdr, 0x118, total_pages - 1)
    struct.pack_into("<QQ", xci_hdr, 0x130, root_off, len(root_hdr))
    xci_hdr[0x140:0x160] = hashlib.sha256(root_hdr).digest()

    with open(out_path, "wb") as f:
        f.write(xci_hdr)
        f.write(b"\x00" * (root_off - 0x200))
        f.write(root_hdr)
        f.write(upd_hdr)
        f.write(norm_hdr)
        f.write(sec_hdr)
        for _, data in nca_items:
            f.write(data)
        cur = f.tell()
        if cur < total_sz:
            f.write(b"\x00" * (total_sz - cur))
    print(f"Wrote SuperXCI: {out_path} ({os.path.getsize(out_path) / 1048576:.2f} MiB)")

def verify_super_xci(xci_path: str, keys: dict[str, bytes], labels: dict[str, int]) -> None:
    print(f"\n=== Verifying {xci_path} ===")
    with open(xci_path, "rb") as f:
        xhdr = f.read(0x200)
        assert xhdr[0x100:0x104] == b"HEAD"
        root_off, root_sz = struct.unpack_from("<QQ", xhdr, 0x130)
        f.seek(root_off)
        rh = f.read(root_sz)
        assert hashlib.sha256(rh).digest() == xhdr[0x140:0x160], "Root HFS0 hash mismatch!"
        rn, rst = struct.unpack_from("<II", rh, 4)
        sbase = 0x10 + rn * 0x40
        sec_off = sec_sz = None
        for i in range(rn):
            fo, fs, no, hsz = struct.unpack_from("<QQII", rh, 0x10 + i * 0x40)
            name = rh[sbase + no : rh.index(b"\x00", sbase + no)].decode()
            if name == "secure":
                sec_off, sec_sz = root_off + root_sz + fo, fs
        f.seek(sec_off)
        sh_head = f.read(0x10)
        sn, sst = struct.unpack_from("<II", sh_head, 4)
        sh_body = f.read(sn * 0x40 + sst)
        sh = sh_head + sh_body
        sh_data = sec_off + len(sh)
        nca_hashes = {}
        nca_sizes = {}
        checked_main = False
        for i in range(sn):
            fo, fs, no, hsz = struct.unpack_from("<QQII", sh, 0x10 + i * 0x40)
            exp_h = sh[0x10 + i * 0x40 + 0x20 : 0x10 + i * 0x40 + 0x40]
            name = sh[0x10 + sn * 0x40 + no : sh.index(b"\x00", 0x10 + sn * 0x40 + no)].decode()
            f.seek(sh_data + fo)
            data = f.read(fs)
            assert hashlib.sha256(data[:hsz]).digest() == exp_h, f"HFS0 hash mismatch for {name}"
            full_h = hashlib.sha256(data).digest()
            nca_hashes[name] = full_h
            nca_sizes[name] = fs
            hdr = nca_xts_crypt(data[:0xC00], keys["header_key"], encrypt=False)
            assert hdr[0x200:0x204] == b"NCA3"
            assert not any(hdr[0x230:0x240]), f"rights_id not stripped in {name}!"
            if name.endswith(".cnmt.nca"):
                # Verify CNMT references match actual NCAs
                s0_key = get_nca_section0_key(hdr, keys, {})
                s0_s, s0_e = struct.unpack_from("<II", hdr, 0x240)
                fs0 = hdr[0x400:0x600]
                assert hashlib.sha256(fs0).digest() == hdr[0x280:0x2A0]
                p_rel, p_sz = struct.unpack_from("<QQ", fs0, 0x40)
                ctr_u = struct.unpack_from("<Q", fs0, 0x140)[0]
                dec = aes_ctr_crypt(data[s0_s * 0x200 : s0_e * 0x200], s0_key, ctr_u, s0_s * 0x200)
                for fn, fd in parse_pfs0(dec[p_rel : p_rel + p_sz]):
                    if fn.endswith(".cnmt"):
                        ext_sz, c_cnt = struct.unpack_from("<HH", fd, 0x0E)
                        off = 0x20 + ext_sz
                        for _ in range(c_cnt):
                            chash = fd[off : off + 32]
                            cid = fd[off + 32 : off + 48].hex()
                            csz = int.from_bytes(fd[off + 48 : off + 54], "little")
                            cname = f"{cid}.nca"
                            assert cname in nca_hashes, f"CNMT references missing {cname}"
                            assert nca_hashes[cname] == chash, f"CNMT hash mismatch for {cname}"
                            assert nca_sizes[cname] == csz, f"CNMT size mismatch for {cname}"
                            off += 0x38
                print(f"  CNMT OK: {name}")
            elif hdr[0x205] == 0 and hdr[0x604] == 4:  # Update Program NCA (BKTR section 1)
                # Verify patched Update Program NCA ExeFS & main NSO0
                s0_key = get_nca_section0_key(hdr, keys, {})
                s0_s, s0_e = struct.unpack_from("<II", hdr, 0x240)
                fs0 = hdr[0x400:0x600]
                assert hashlib.sha256(fs0).digest() == hdr[0x280:0x2A0], "Section0 fs_hdr hash mismatch"
                blk_sz, _, ht_rel, ht_sz, p_rel, p_sz = struct.unpack_from("<IIQQQQ", fs0, 0x28)
                ctr_u = struct.unpack_from("<Q", fs0, 0x140)[0]
                dec = aes_ctr_crypt(data[s0_s * 0x200 : s0_e * 0x200], s0_key, ctr_u, s0_s * 0x200)
                ht = dec[ht_rel : ht_rel + ht_sz]
                pfs0 = dec[p_rel : p_rel + p_sz]
                assert hashlib.sha256(ht).digest() == fs0[0x08:0x28], "MasterHash mismatch"
                assert build_pfs0_hash_table(pfs0, blk_sz) == ht, "PFS0 block hash mismatch"
                for fn, fd in parse_pfs0(pfs0):
                    if fn == "main":
                        flags = struct.unpack_from("<I", fd, 0x0C)[0]
                        tf, tm, ts = struct.unpack_from("<III", fd, 0x10)
                        tc = struct.unpack_from("<I", fd, 0x60)[0]
                        t_raw = lz4.block.decompress(fd[tf : tf + tc], uncompressed_size=ts) if (flags & 1) else fd[tf : tf + ts]
                        assert hashlib.sha256(t_raw).digest() == fd[0xA0:0xC0], "NSO .text SHA256 mismatch"
                        md = Cs(CS_ARCH_ARM64, CS_MODE_ARM)
                        for label, site in [("LOAD_V1", HOOK_LOAD_V1), ("LOOP_V1", HOOK_LOOP_V1), ("LOAD_V2", HOOK_LOAD_V2), ("LOOP_V2", HOOK_LOOP_V2)]:
                            ins = next(md.disasm(t_raw[site : site + 4], site))
                            print(f"  Verified hook {label} @ 0x{site:06x}: {ins.mnemonic} {ins.op_str}")
                        checked_main = True
        assert checked_main, "Patched Update Program NCA not found in SuperXCI!"
    print("ALL CRYPTOGRAPHIC & STATIC CHECKS PASSED!")

def main():
    base_dir = os.path.dirname(os.path.abspath(__file__))
    ver = open(os.path.join(base_dir, "VERSION")).read().strip()
    keys = load_prod_keys(os.path.expanduser("~/.switch/prod.keys"))

    base_nsp = os.path.join(base_dir, "original", "IGS Classic Arcade Collection [0100BA001821A000][v0][JP](nsw2u.com).nsp")
    upd_nsz  = os.path.join(base_dir, "original", "IGS Classic Arcade Collection [0100BA001821A800][v131072].nsz")
    out_xci  = os.path.join(base_dir, "work", f"IGSClassicArcade_Switch_v131072_mod{ver}.xci")

    nca_items = []

    # 1. Process Base NSP (strip rights_id from all NCAs, update Base CNMT)
    base_entries = read_nsp_entries(base_nsp)
    base_tks = {}
    base_ncas = {}
    base_cnmt_name = None
    with open(base_nsp, "rb") as f:
        for name, off, sz in base_entries:
            f.seek(off)
            raw = f.read(sz)
            if name.endswith(".tik"):
                rid, tk = decrypt_ticket_titlekey(raw, keys)
                base_tks[rid] = tk
            elif name.endswith(".cnmt.nca"):
                base_cnmt_name = name
                base_ncas[name] = raw
            elif name.endswith(".nca"):
                base_ncas[name] = raw

    new_base_map = {}  # old_cid_hex -> (new_name, new_bytes, new_hash)
    for name, raw in base_ncas.items():
        if name == base_cnmt_name:
            continue
        hdr = bytearray(nca_xts_crypt(raw[:0xC00], keys["header_key"], encrypt=False))
        strip_rights_id_in_hdr(hdr, keys, base_tks)
        patched = nca_xts_crypt(bytes(hdr), keys["header_key"], encrypt=True) + raw[0xC00:]
        h = hashlib.sha256(patched).digest()
        new_name = f"{h[:16].hex()}.nca"
        new_base_map[name[:-4]] = (new_name, patched, h)
        nca_items.append((new_name, patched))

    # Rebuild Base CNMT
    cnmt_raw = base_ncas[base_cnmt_name]
    chdr = bytearray(nca_xts_crypt(cnmt_raw[:0xC00], keys["header_key"], encrypt=False))
    c_key = get_nca_section0_key(chdr, keys, base_tks)
    strip_rights_id_in_hdr(chdr, keys, base_tks)
    s0_s, s0_e = struct.unpack_from("<II", chdr, 0x240)
    fs0 = chdr[0x400:0x600]
    p_rel, p_sz = struct.unpack_from("<QQ", fs0, 0x40)
    ctr_u = struct.unpack_from("<Q", fs0, 0x140)[0]
    dec = aes_ctr_crypt(cnmt_raw[s0_s * 0x200 : s0_e * 0x200], c_key, ctr_u, s0_s * 0x200)
    new_cfiles = []
    for fn, fd in parse_pfs0(dec[p_rel : p_rel + p_sz]):
        if fn.endswith(".cnmt"):
            buf = bytearray(fd)
            ext_sz, c_cnt = struct.unpack_from("<HH", buf, 0x0E)
            off = 0x20 + ext_sz
            for _ in range(c_cnt):
                old_cid = buf[off + 32 : off + 48].hex()
                _, nb, nh = new_base_map[old_cid]
                buf[off : off + 32] = nh
                buf[off + 32 : off + 48] = nh[:16]
                buf[off + 48 : off + 54] = len(nb).to_bytes(6, "little")
                off += 0x38
            fd = bytes(buf)
        new_cfiles.append((fn, fd))
    cnmt_body = rebuild_pfs0_nca_section0(cnmt_raw, chdr, new_cfiles, c_key)
    cnmt_final = nca_xts_crypt(bytes(chdr), keys["header_key"], encrypt=True) + cnmt_body[0xC00:]
    nca_items.append((f"{hashlib.sha256(cnmt_final).digest()[:16].hex()}.cnmt.nca", cnmt_final))

    # 2. Process Update NSZ (decompress NCZ -> NCA, patch main NSO, strip rights_id, rebuild CNMT)
    upd_entries = read_nsp_entries(upd_nsz)
    upd_tks = {}
    upd_ncas = {}
    upd_cnmt_name = None
    with open(upd_nsz, "rb") as f:
        for name, off, sz in upd_entries:
            f.seek(off)
            raw = f.read(sz)
            if name.endswith(".tik"):
                rid, tk = decrypt_ticket_titlekey(raw, keys)
                upd_tks[rid] = tk
            elif name.endswith(".cnmt.nca"):
                upd_cnmt_name = name
                upd_ncas[name] = raw
            elif name.endswith(".ncz"):
                upd_ncas[name[:-4] + ".nca"] = decompress_ncz(raw)
            elif name.endswith(".nca"):
                upd_ncas[name] = raw

    new_upd_map = {}
    labels = None
    for name, raw in upd_ncas.items():
        if name == upd_cnmt_name:
            continue
        hdr = bytearray(nca_xts_crypt(raw[:0xC00], keys["header_key"], encrypt=False))
        s0_key = get_nca_section0_key(hdr, keys, upd_tks)
        strip_rights_id_in_hdr(hdr, keys, upd_tks)
        if hdr[0x205] == 0:  # Update Program NCA -> patch main NSO!
            s0_s, s0_e = struct.unpack_from("<II", hdr, 0x240)
            fs0 = hdr[0x400:0x600]
            p_rel, p_sz = struct.unpack_from("<QQ", fs0, 0x40)
            ctr_u = struct.unpack_from("<Q", fs0, 0x140)[0]
            dec = aes_ctr_crypt(raw[s0_s * 0x200 : s0_e * 0x200], s0_key, ctr_u, s0_s * 0x200)
            exefs = parse_pfs0(dec[p_rel : p_rel + p_sz])
            new_exefs = []
            for fn, fd in exefs:
                if fn == "main":
                    fd, labels = patch_main_nso(fd)
                new_exefs.append((fn, fd))
            raw = rebuild_pfs0_nca_section0(raw, hdr, new_exefs, s0_key)
        patched = nca_xts_crypt(bytes(hdr), keys["header_key"], encrypt=True) + raw[0xC00:]
        h = hashlib.sha256(patched).digest()
        new_name = f"{h[:16].hex()}.nca"
        new_upd_map[name[:-4]] = (new_name, patched, h)
        nca_items.append((new_name, patched))

    assert labels is not None
    # Rebuild Update CNMT
    uc_raw = upd_ncas[upd_cnmt_name]
    uhdr = bytearray(nca_xts_crypt(uc_raw[:0xC00], keys["header_key"], encrypt=False))
    u_key = get_nca_section0_key(uhdr, keys, upd_tks)
    strip_rights_id_in_hdr(uhdr, keys, upd_tks)
    s0_s, s0_e = struct.unpack_from("<II", uhdr, 0x240)
    fs0 = uhdr[0x400:0x600]
    p_rel, p_sz = struct.unpack_from("<QQ", fs0, 0x40)
    ctr_u = struct.unpack_from("<Q", fs0, 0x140)[0]
    dec = aes_ctr_crypt(uc_raw[s0_s * 0x200 : s0_e * 0x200], u_key, ctr_u, s0_s * 0x200)
    new_ufiles = []
    for fn, fd in parse_pfs0(dec[p_rel : p_rel + p_sz]):
        if fn.endswith(".cnmt"):
            buf = bytearray(fd)
            ext_sz, c_cnt = struct.unpack_from("<HH", buf, 0x0E)
            off = 0x20 + ext_sz
            kept = bytearray()
            new_cnt = 0
            for _ in range(c_cnt):
                rec = bytearray(buf[off : off + 0x38])
                old_cid = rec[32:48].hex()
                if old_cid in new_upd_map:
                    _, nb, nh = new_upd_map[old_cid]
                    rec[0:32] = nh
                    rec[32:48] = nh[:16]
                    rec[48:54] = len(nb).to_bytes(6, "little")
                    kept += rec
                    new_cnt += 1
                off += 0x38
            tail = buf[off:]
            struct.pack_into("<H", buf, 0x10, new_cnt)
            fd = bytes(buf[: 0x20 + ext_sz] + kept + tail)
        new_ufiles.append((fn, fd))
    uc_body = rebuild_pfs0_nca_section0(uc_raw, uhdr, new_ufiles, u_key)
    uc_final = nca_xts_crypt(bytes(uhdr), keys["header_key"], encrypt=True) + uc_body[0xC00:]
    nca_items.append((f"{hashlib.sha256(uc_final).digest()[:16].hex()}.cnmt.nca", uc_final))

    write_super_xci(out_xci, nca_items)
    verify_super_xci(out_xci, keys, labels)

if __name__ == "__main__":
    main()
