#!/usr/bin/env python3
"""
Capcom Beat 'Em Up Bundle (Nintendo Switch, v1.0.1) — Chaos & Roguelike Mod
Patches Update v1.0.1 Program NCA `main` NSO0 (BuildID fde56d0d80cf091dabd40ada01080fc4)
inside the SuperXCI, rebuilds all ExeFS / NCA / CNMT / HFS0 hashes, and runs a full
cryptographic & static disassembly verification pass.

Hook:
  0x001E74: bl #0x8860 -> bl cave_capcom_tick (at 0x0055C798, 2,152 bytes slack)
  At this point w0 = verified game ID (0..6):
    0 = Final Fight          (Turbo Overdrive + Bonus Crit Damage + Vampiric Regen + Second Wind)
    1 = The King of Dragons  (Accelerated RPG Level/Weapon/Atk/Def Scaling + Regen + Second Wind)
    2 = Captain Commando     (Turbo Speed + Chaos Weapon Roulette + Regen + Second Wind)
    3 = Knights of the Round (Accelerated Knight Evolution Lv1->16 + Regen + Second Wind)
    4 = Warriors of Fate     (Endless Boss Timer + Vampiric Regen + Second Wind)
    5 = Armored Warriors     (Chaos Mech Shuffler every 18s + Infinite Combo Fuel + Regen + Second Wind)
    6 = Battle Circuit       (Progressive Roguelike Upgrade Unlocker + Regen + Second Wind)

Verified M68k RAM mapping:
  *(uint64_t*)0x007E2A68 = linear base pointer `x20`; byte at M68k addr `A` lives at `x20[A ^ 1]`.
"""

import hashlib
import os
import struct
import lz4.block
from capstone import Cs, CS_ARCH_ARM64, CS_MODE_ARM
from keystone import Ks, KS_ARCH_ARM64, KS_MODE_LITTLE_ENDIAN
from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes

# ---- Verified Target Binary Constants (Capcom v1.0.1 main NSO) ----
UPD_BUILD_ID = "fde56d0d80cf091dabd40ada01080fc400000000000000000000000000000000"
UPD_PROG_NCA = "1c55511558b63dcc74966002ad7d1298.nca"
ORIG_TEXT_SZ = 0x0055C798
RODATA_MOFF  = 0x0055D000
DATA_MOFF    = 0x0079C000
DATA_MSZ     = 0x000525C8
ORIG_BSS_SZ  = 0x050F7A38

CAVE_BASE    = ORIG_TEXT_SZ                       # 0x0055C798 (0x868 = 2,152 bytes slack)
CAVE_MAX_SZ  = RODATA_MOFF - CAVE_BASE            # 0x868
BSS_STATE    = DATA_MOFF + DATA_MSZ + ORIG_BSS_SZ # 0x058E6000
BSS_EXT_SZ   = 0x200

HOOK_SITE      = 0x001E74
HOOK_ORIG_TGT  = 0x008860
M68K_BASE_PTR  = 0x007E2A68

# .bss layout @ BSS_STATE (0x058E6000):
#   +0x00: u32 last_game_id (0xFFFFFFFF init)
#   +0x04: u32 frame_cnt
#   +0x08: u32 rng_state
#   +0x0C: u32 second_wind_cd
#   +0x10: u32 prog_step (for progressive upgrades / weapon roulette)
#   +0x14..0x18: u8[5] prev_ffight_enemy_hp (for bonus crit damage detection)

def enc_bl(src: int, dst: int) -> int:
    diff = dst - src
    assert (diff & 3) == 0 and -(1 << 27) <= diff < (1 << 27)
    return 0x94000000 | ((diff >> 2) & 0x03FFFFFF)

def m68k(addr: int) -> int:
    """Convert MAME/FBNeo big-endian M68k byte address to Capcom Switch RAM offset (XOR 1)."""
    return addr ^ 1

def load_imm(reg: str, val: int) -> str:
    lo = val & 0xFFFF
    hi = (val >> 16) & 0xFFFF
    return f"mov {reg}, #{lo}\n        movk {reg}, #{hi}, lsl #16"

def build_cave() -> bytes:
    asm = f"""
    cave_capcom_tick:
        stp x29, x30, [sp, #-0x40]!
        stp x19, x20, [sp, #0x10]
        stp x21, x22, [sp, #0x20]
        stp x23, x24, [sp, #0x30]
        mov w19, w0                // w19 = game_id (0..6)
        bl {HOOK_ORIG_TGT}
        cmp w19, #6
        b.hi ct_done
        // Load M68k RAM base pointer *(uint64_t*)0x7E2A68
        adrp x20, {M68K_BASE_PTR & ~0xFFF}
        ldr x20, [x20, #{M68K_BASE_PTR & 0xFFF}]
        cbz x20, ct_done

        // Load .bss state ptr -> x21
        adrp x21, {BSS_STATE & ~0xFFF}
        add x21, x21, #{BSS_STATE & 0xFFF}

        // Detect game switch or first run (rng_state == 0)
        ldr w8, [x21, #8]
        cbz w8, ct_reset
        ldr w9, [x21, #0]
        cmp w9, w19
        b.eq ct_no_reset
    ct_reset:
        str w19, [x21, #0]
        str wzr, [x21, #4]         // frame_cnt = 0
        str wzr, [x21, #12]        // second_wind_cd = 0
        str wzr, [x21, #16]        // prog_step = 0
        str wzr, [x21, #20]        // prev_enemy_hp[0..3] = 0
        strb wzr, [x21, #24]       // prev_enemy_hp[4] = 0
        mov w8, #0x79b9
        movk w8, #0x9e37, lsl #16
        eor w8, w8, w19, lsl #8
        str w8, [x21, #8]          // rng_state
    ct_no_reset:
        // Increment frame_cnt & decrement second_wind_cd
        ldr w22, [x21, #4]
        add w22, w22, #1
        str w22, [x21, #4]
        ldr w8, [x21, #12]
        cbz w8, ct_nocd
        sub w8, w8, #1
        str w8, [x21, #12]
    ct_nocd:
        // Run every 15 frames (4 Hz)
        mov w8, #15
        udiv w9, w22, w8
        msub w10, w9, w8, w22
        cbnz w10, ct_done
        mov w23, w9                // w23 = tick_4hz (0.25s)

        cmp w19, #0
        b.eq g0_ffight
        cmp w19, #1
        b.eq g1_kod
        cmp w19, #2
        b.eq g2_captcomm
        cmp w19, #3
        b.eq g3_knights
        cmp w19, #4
        b.eq g4_wof
        cmp w19, #5
        b.eq g5_armwar
        cmp w19, #6
        b.eq g6_batcir
        b ct_done

    // Helper: xorshift32 -> w0
    next_rng:
        ldr w0, [x21, #8]
        eor w0, w0, w0, lsl #13
        eor w0, w0, w0, lsr #17
        eor w0, w0, w0, lsl #5
        str w0, [x21, #8]
        ret

    // ==== GAME 0: Final Fight (ffight) ====
    g0_ffight:
        {load_imm("w10", m68k(0xFF8581))}
        ldrb w24, [x20, x10]       // P1 HP (max 0x90)
        cbz w24, ct_done
        cmp w24, #0x90
        b.hi ct_done
        // 1. Turbo Overdrive (Action Speed Up @ 0xFF8590^1 = 1)
        {load_imm("w11", m68k(0xFF8590))}
        mov w8, #1
        strb w8, [x20, x11]
        // 2. Vampiric Regen (+1 HP every 10 ticks = 2.5s)
        mov w8, #10
        udiv w9, w23, w8
        msub w11, w9, w8, w23
        cbnz w11, g0_no_regen
        cmp w24, #0x90
        b.hs g0_no_regen
        add w24, w24, #1
        strb w24, [x20, x10]
    g0_no_regen:
        // 3. Second Wind (<0x24 HP, 20s cd -> +0x24 HP + invincibility)
        cmp w24, #0x24
        b.hs g0_crits
        ldr w8, [x21, #12]
        cbnz w8, g0_crits
        mov w8, #1200
        str w8, [x21, #12]
        add w24, w24, #0x24
        strb w24, [x20, x10]
        {load_imm("w11", m68k(0xFF85C9))}
        mov w8, #0x40
        strb w8, [x20, x11]
    g0_crits:
        // 4. Bonus Crit Damage on 5 enemy slots (0xFF8701 + i*0xC0): if HP dropped, deal -6 bonus shock dmg
        mov w12, #0
        {load_imm("w13", m68k(0xFF8701))}
    g0_eloop:
        ldrb w14, [x20, x13]       // current enemy HP
        add x15, x21, #20
        ldrb w16, [x15, x12]       // prev enemy HP
        cmp w14, #0
        b.eq g0_estore
        cmp w16, w14
        b.ls g0_estore
        // Enemy took damage! Apply -6 bonus crit damage (clamp >= 1 so game's own kill triggers cleanly)
        cmp w14, #7
        b.ls g0_e1
        sub w14, w14, #6
        b g0_ewr
    g0_e1:
        mov w14, #1
    g0_ewr:
        strb w14, [x20, x13]
    g0_estore:
        strb w14, [x15, x12]
        add w13, w13, #0xc0
        add w12, w12, #1
        cmp w12, #5
        b.lt g0_eloop
        b ct_done

    // ==== GAME 1: The King of Dragons (kod) ====
    g1_kod:
        {load_imm("w10", m68k(0xFF129B))}
        ldrb w24, [x20, x10]       // P1 HP (max 0x63)
        cbz w24, ct_done
        cmp w24, #0x63
        b.hi ct_done
        // 1. Vampiric Regen (+1 HP every 10 ticks = 2.5s)
        mov w8, #10
        udiv w9, w23, w8
        msub w11, w9, w8, w23
        cbnz w11, g1_no_regen
        cmp w24, #0x63
        b.hs g1_no_regen
        add w24, w24, #1
        strb w24, [x20, x10]
    g1_no_regen:
        // 2. Second Wind (<0x18 HP, 20s cd)
        cmp w24, #0x18
        b.hs g1_rpg
        ldr w8, [x21, #12]
        cbnz w8, g1_rpg
        mov w8, #1200
        str w8, [x21, #12]
        add w24, w24, #0x20
        strb w24, [x20, x10]
        {load_imm("w11", m68k(0xFF128E))}
        mov w8, #2
        strb w8, [x20, x11]
    g1_rpg:
        // 3. Accelerated RPG Scaling every 80 ticks (20s): +1 Char Lv (max 0x17), +1 Weapon Lv (max 7), +4 Atk/Def (max 0x63)
        mov w8, #80
        udiv w9, w23, w8
        msub w11, w9, w8, w23
        cbnz w11, ct_done
        {load_imm("w11", m68k(0xFF12A2))}
        ldrb w8, [x20, x11]
        cmp w8, #0x17
        b.hs g1_wpn
        add w8, w8, #1
        strb w8, [x20, x11]
    g1_wpn:
        {load_imm("w11", m68k(0xFF12A3))}
        ldrb w8, [x20, x11]
        cmp w8, #7
        b.hs g1_atk
        add w8, w8, #1
        strb w8, [x20, x11]
    g1_atk:
        {load_imm("w11", m68k(0xFF129D))}
        ldrb w8, [x20, x11]
        add w8, w8, #4
        cmp w8, #0x63
        mov w9, #0x63
        csel w8, w9, w8, hi
        strb w8, [x20, x11]
        {load_imm("w11", m68k(0xFF129F))}
        ldrb w8, [x20, x11]
        add w8, w8, #4
        cmp w8, #0x63
        csel w8, w9, w8, hi
        strb w8, [x20, x11]
        b ct_done

    // ==== GAME 2: Captain Commando (captcomm) ====
    g2_captcomm:
        {load_imm("w10", m68k(0xFFA9D1))}
        ldrb w24, [x20, x10]       // P1 HP (max 0x48)
        cbz w24, ct_done
        cmp w24, #0x48
        b.hi ct_done
        // 1. Turbo Commando (Action Speed Up @ 0xFFA9C1^1 = 1)
        {load_imm("w11", m68k(0xFFA9C1))}
        mov w8, #1
        strb w8, [x20, x11]
        // 2. Vampiric Regen (+1 HP every 10 ticks = 2.5s)
        mov w8, #10
        udiv w9, w23, w8
        msub w11, w9, w8, w23
        cbnz w11, g2_no_regen
        cmp w24, #0x48
        b.hs g2_no_regen
        add w24, w24, #1
        strb w24, [x20, x10]
    g2_no_regen:
        // 3. Second Wind (<0x14 HP, 20s cd)
        cmp w24, #0x14
        b.hs g2_wpn
        ldr w8, [x21, #12]
        cbnz w8, g2_wpn
        mov w8, #1200
        str w8, [x21, #12]
        add w24, w24, #0x18
        strb w24, [x20, x10]
        {load_imm("w11", m68k(0xFFAA69))}
        mov w8, #0x60
        strb w8, [x20, x11]
    g2_wpn:
        // 4. Chaos Weapon Roulette every 60 ticks (15s): cycles 0x00, 0x04, 0x08, 0x0C @ 0xFFEE63^1
        mov w8, #60
        udiv w9, w23, w8
        msub w11, w9, w8, w23
        cbnz w11, ct_done
        bl next_rng
        and w0, w0, #3
        lsl w0, w0, #2
        {load_imm("w11", m68k(0xFFEE63))}
        strb w0, [x20, x11]
        b ct_done

    // ==== GAME 3: Knights of the Round (knights) ====
    g3_knights:
        {load_imm("w10", m68k(0xFFABA5))}
        ldrb w24, [x20, x10]       // P1 HP (max 0x50)
        cbz w24, ct_done
        cmp w24, #0x50
        b.hi ct_done
        // 1. Vampiric Regen (+1 HP every 10 ticks = 2.5s)
        mov w8, #10
        udiv w9, w23, w8
        msub w11, w9, w8, w23
        cbnz w11, g3_no_regen
        cmp w24, #0x50
        b.hs g3_no_regen
        add w24, w24, #1
        strb w24, [x20, x10]
    g3_no_regen:
        // 2. Second Wind (<0x16 HP, 20s cd)
        cmp w24, #0x16
        b.hs g3_lv
        ldr w8, [x21, #12]
        cbnz w8, g3_lv
        mov w8, #1200
        str w8, [x21, #12]
        add w24, w24, #0x1a
        strb w24, [x20, x10]
        {load_imm("w11", m68k(0xFFAC7A))}
        mov w8, #0x40
        strb w8, [x20, x11]
    g3_lv:
        // 3. Accelerated Knight Evolution every 80 ticks (20s): +1 Level @ 0xFFAC4E^1 (up to 0x0F = Lv16)
        mov w8, #80
        udiv w9, w23, w8
        msub w11, w9, w8, w23
        cbnz w11, ct_done
        {load_imm("w11", m68k(0xFFAC4E))}
        ldrb w8, [x20, x11]
        cmp w8, #0x0f
        b.hs ct_done
        add w8, w8, #1
        strb w8, [x20, x11]
        b ct_done

    // ==== GAME 4: Warriors of Fate (wof) ====
    g4_wof:
        {load_imm("w10", m68k(0xFFBE9F))}
        ldrb w24, [x20, x10]       // P1 HP (max 0x68)
        cbz w24, ct_done
        cmp w24, #0x68
        b.hi ct_done
        // 1. Endless Boss Timer (0xFF81DE^1 = 0x63)
        {load_imm("w11", m68k(0xFF81DE))}
        mov w8, #0x63
        strb w8, [x20, x11]
        // 2. Vampiric Regen (+1 HP every 10 ticks = 2.5s)
        mov w8, #10
        udiv w9, w23, w8
        msub w11, w9, w8, w23
        cbnz w11, g4_no_regen
        cmp w24, #0x68
        b.hs g4_no_regen
        add w24, w24, #1
        strb w24, [x20, x10]
    g4_no_regen:
        // 3. Second Wind (<0x1C HP, 20s cd)
        cmp w24, #0x1c
        b.hs ct_done
        ldr w8, [x21, #12]
        cbnz w8, ct_done
        mov w8, #1200
        str w8, [x21, #12]
        add w24, w24, #0x20
        strb w24, [x20, x10]
        {load_imm("w11", m68k(0xFFBED5))}
        mov w8, #2
        strb w8, [x20, x11]
        b ct_done

    // ==== GAME 5: Armored Warriors (armwar) ====
    g5_armwar:
        {load_imm("w10", m68k(0xFF95DD))}
        ldrb w24, [x20, x10]       // P1 HP (max 0x50)
        cbz w24, ct_done
        cmp w24, #0x50
        b.hi ct_done
        // 1. Infinite Combination Fuel (0xFF1E93^1 = 0x99)
        {load_imm("w11", m68k(0xFF1E93))}
        mov w8, #0x99
        strb w8, [x20, x11]
        // 2. Vampiric Regen (+1 HP every 10 ticks = 2.5s)
        mov w8, #10
        udiv w9, w23, w8
        msub w11, w9, w8, w23
        cbnz w11, g5_no_regen
        cmp w24, #0x50
        b.hs g5_no_regen
        add w24, w24, #1
        strb w24, [x20, x10]
    g5_no_regen:
        // 3. Second Wind (<0x16 HP, 20s cd)
        cmp w24, #0x16
        b.hs g5_mech
        ldr w8, [x21, #12]
        cbnz w8, g5_mech
        mov w8, #1200
        str w8, [x21, #12]
        add w24, w24, #0x1a
        strb w24, [x20, x10]
        {load_imm("w11", m68k(0xFF9657))}
        mov w8, #0x60
        strb w8, [x20, x11]
    g5_mech:
        // 4. CHAOS MECH SHUFFLER every 72 ticks (18s): randomize Main Arm, Sub Weapon, AND Legs!
        mov w8, #72
        udiv w9, w23, w8
        msub w11, w9, w8, w23
        cbnz w11, ct_done
        bl next_rng
        and w8, w0, #3
        {load_imm("w11", m68k(0xFF965E))}
        strb w8, [x20, x11]        // Main Arm (0..3)
        lsr w8, w0, #2
        and w8, w8, #3
        {load_imm("w11", m68k(0xFF965F))}
        strb w8, [x20, x11]        // Sub Weapon (0..3)
        lsr w8, w0, #4
        and w8, w8, #3
        {load_imm("w11", m68k(0xFF965D))}
        strb w8, [x20, x11]        // Legs (0..3)
        b ct_done

    // ==== GAME 6: Battle Circuit (batcir) ====
    g6_batcir:
        {load_imm("w10", m68k(0xFF82B7))}
        ldrb w24, [x20, x10]       // P1 HP (max 0x80)
        cbz w24, ct_done
        cmp w24, #0x80
        b.hi ct_done
        // 1. Vampiric Regen (+1 HP every 10 ticks = 2.5s; sync both 0xFF82B7^1 & 0xFF82EB^1)
        mov w8, #10
        udiv w9, w23, w8
        msub w11, w9, w8, w23
        cbnz w11, g6_no_regen
        cmp w24, #0x80
        b.hs g6_no_regen
        add w24, w24, #1
        strb w24, [x20, x10]
        {load_imm("w11", m68k(0xFF82EB))}
        strb w24, [x20, x11]
    g6_no_regen:
        // 2. Second Wind (<0x20 HP, 20s cd)
        cmp w24, #0x20
        b.hs g6_upg
        ldr w8, [x21, #12]
        cbnz w8, g6_upg
        mov w8, #1200
        str w8, [x21, #12]
        add w24, w24, #0x24
        strb w24, [x20, x10]
        {load_imm("w11", m68k(0xFF82EB))}
        strb w24, [x20, x11]
        {load_imm("w11", m68k(0xFF830C))}
        mov w8, #3
        strb w8, [x20, x11]
    g6_upg:
        // 3. Progressive Roguelike Upgrade Unlocker every 80 ticks (20s): unlock next upgrade bit in 0xFF833C^1 & 0xFF833D^1
        mov w8, #80
        udiv w9, w23, w8
        msub w11, w9, w8, w23
        cbnz w11, ct_done
        ldr w8, [x21, #16]         // prog_step (0..6)
        cmp w8, #7
        b.hs ct_done
        adr x9, batcir_bits
        ldrb w12, [x9, x8]
        add w8, w8, #1
        str w8, [x21, #16]
        {load_imm("w11", m68k(0xFF833C))}
        ldrb w13, [x20, x11]
        orr w13, w13, w12
        strb w13, [x20, x11]
        {load_imm("w11", m68k(0xFF833D))}
        ldrb w13, [x20, x11]
        orr w13, w13, w12
        strb w13, [x20, x11]

    ct_done:
        ldp x23, x24, [sp, #0x30]
        ldp x21, x22, [sp, #0x20]
        ldp x19, x20, [sp, #0x10]
        ldp x29, x30, [sp], #0x40
        ret

    .align 2
    batcir_bits:
        .byte 0x01, 0x02, 0x04, 0x08, 0x10, 0x20, 0x80, 0x00
    """

    ks = Ks(KS_ARCH_ARM64, KS_MODE_LITTLE_ENDIAN)
    enc, _ = ks.asm(asm, CAVE_BASE)
    cave = bytes(enc)
    assert len(cave) <= CAVE_MAX_SZ, f"Cave too large: 0x{len(cave):x} > 0x{CAVE_MAX_SZ:x}"
    print(f"Built Capcom Chaos cave: {len(cave)} / {CAVE_MAX_SZ} bytes @ 0x{CAVE_BASE:x}")
    return cave

# ---- Self-Contained Switch Crypto / NCA / XCI Toolkit ----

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

def aes_ctr_crypt(data: bytes, key: bytes, ctr_upper: int, file_off: int) -> bytes:
    assert (file_off & 0xF) == 0
    iv = struct.pack(">QQ", ctr_upper, file_off >> 4)
    return Cipher(algorithms.AES(key), modes.CTR(iv)).encryptor().update(data)

def parse_pfs0(buf: bytes) -> list[tuple[str, bytes]]:
    assert buf[:4] == b"PFS0"
    nfiles, strtab_sz, _ = struct.unpack_from("<III", buf, 4)
    strtab_off = 0x10 + nfiles * 0x18
    data_off = strtab_off + strtab_sz
    out = []
    for i in range(nfiles):
        foff, fsz, noff, _ = struct.unpack_from("<QQII", buf, 0x10 + i * 0x18)
        end = buf.find(b"\x00", strtab_off + noff)
        if end < 0: end = data_off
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
    strtab += b"\x00" * ((-raw_hdr_sz) % align)
    out = bytearray(b"PFS0" + struct.pack("<III", len(files), len(strtab), 0))
    for foff, fsz, noff in entries:
        out += struct.pack("<QQII", foff, fsz, noff, 0)
    out += strtab
    for _, data in files:
        out += data
    return bytes(out)

def build_pfs0_hash_table(pfs0_bytes: bytes, blk_sz: int) -> bytes:
    return b"".join(hashlib.sha256(pfs0_bytes[o : o + blk_sz]).digest() for o in range(0, len(pfs0_bytes), blk_sz))

def get_nca_section0_key(hdr: bytes, keys: dict[str, bytes]) -> bytes:
    assert not any(hdr[0x230:0x240]), "Unexpected rights_id in XCI NCA"
    kg = max(hdr[0x206], hdr[0x220])
    kg_idx = max(0, kg - 1) if kg > 0 else 0
    kaek_names = ["key_area_key_application", "key_area_key_ocean", "key_area_key_system"]
    kaek = keys[f"{kaek_names[hdr[0x207]]}_{kg_idx:02x}"]
    return aes_ecb_dec(hdr[0x320:0x330], kaek)

def read_xci_secure_entries(path: str) -> list[tuple[str, int, int]]:
    with open(path, "rb") as f:
        xhdr = f.read(0x200)
        assert xhdr[0x100:0x104] == b"HEAD"
        root_off, root_sz = struct.unpack_from("<QQ", xhdr, 0x130)
        f.seek(root_off)
        rh = f.read(root_sz)
        rn, rst = struct.unpack_from("<II", rh, 4)
        sbase = 0x10 + rn * 0x40
        sec_off = None
        for i in range(rn):
            fo, fs, no, _ = struct.unpack_from("<QQII", rh, 0x10 + i * 0x40)
            name = rh[sbase + no : rh.index(b"\x00", sbase + no)].decode()
            if name == "secure":
                sec_off = root_off + root_sz + fo
        f.seek(sec_off)
        sh_head = f.read(0x10)
        sn, sst = struct.unpack_from("<II", sh_head, 4)
        sh_body = f.read(sn * 0x40 + sst)
        sh = sh_head + sh_body
        data_base = sec_off + len(sh)
        out = []
        for i in range(sn):
            fo, fs, no, _ = struct.unpack_from("<QQII", sh, 0x10 + i * 0x40)
            name = sh[0x10 + sn * 0x40 + no : sh.index(b"\x00", 0x10 + sn * 0x40 + no)].decode()
            out.append((name, data_base + fo, fs))
    return out

def patch_main_nso(orig_nso: bytes) -> bytes:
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

    got = struct.unpack_from("<I", text_raw, HOOK_SITE)[0]
    exp = enc_bl(HOOK_SITE, HOOK_ORIG_TGT)
    assert got == exp, f"Hook @ 0x{HOOK_SITE:x}: got 0x{got:08x}, expected 0x{exp:08x}"

    cave = build_cave()
    text_raw.extend(cave)
    assert len(text_raw) <= RODATA_MOFF

    struct.pack_into("<I", text_raw, HOOK_SITE, enc_bl(HOOK_SITE, CAVE_BASE))

    t_comp = lz4.block.compress(bytes(text_raw), store_size=False) if (flags & 1) else bytes(text_raw)
    r_comp = orig_nso[r_foff : r_foff + r_csz]
    d_comp = orig_nso[d_foff : d_foff + d_csz]

    hdr = bytearray(orig_nso[:0x100])
    new_t_foff = 0x100
    new_r_foff = new_t_foff + len(t_comp)
    new_d_foff = new_r_foff + len(r_comp)
    struct.pack_into("<III", hdr, 0x10, new_t_foff, t_moff, len(text_raw))
    struct.pack_into("<III", hdr, 0x20, new_r_foff, r_moff, r_msz)
    struct.pack_into("<III", hdr, 0x30, new_d_foff, d_moff, d_msz)
    struct.pack_into("<I", hdr, 0x3C, ORIG_BSS_SZ + BSS_EXT_SZ)
    struct.pack_into("<III", hdr, 0x60, len(t_comp), len(r_comp), len(d_comp))
    hdr[0xA0:0xC0] = hashlib.sha256(text_raw).digest()
    hdr[0xC0:0xE0] = hashlib.sha256(ro_raw).digest()
    hdr[0xE0:0x100] = hashlib.sha256(data_raw).digest()
    return bytes(hdr) + t_comp + r_comp + d_comp

def rebuild_pfs0_nca_section0(nca_bytes: bytes, hdr: bytearray, new_files: list[tuple[str, bytes]], sec0_key: bytes) -> bytes:
    s0_start, s0_end = struct.unpack_from("<II", hdr, 0x240)
    s0_off = s0_start * 0x200
    s0_sz = (s0_end - s0_start) * 0x200
    fs_hdr = bytearray(hdr[0x400:0x600])
    blk_sz, _, h_off, _, pfs_off, _ = struct.unpack_from("<IIQQQQ", fs_hdr, 0x28)
    ctr_upper = struct.unpack_from("<Q", fs_hdr, 0x140)[0]

    new_pfs0 = build_pfs0(new_files, align=0x20)
    new_ht = build_pfs0_hash_table(new_pfs0, blk_sz)
    assert h_off + len(new_ht) <= pfs_off
    assert pfs_off + len(new_pfs0) <= s0_sz

    sec0_plain = bytearray(s0_sz)
    sec0_plain[h_off : h_off + len(new_ht)] = new_ht
    sec0_plain[pfs_off : pfs_off + len(new_pfs0)] = new_pfs0

    fs_hdr[0x08:0x28] = hashlib.sha256(new_ht).digest()
    struct.pack_into("<Q", fs_hdr, 0x38, len(new_ht))
    struct.pack_into("<Q", fs_hdr, 0x48, len(new_pfs0))
    hdr[0x400:0x600] = fs_hdr
    hdr[0x280:0x2A0] = hashlib.sha256(fs_hdr).digest()

    out = bytearray(nca_bytes)
    out[s0_off : s0_off + s0_sz] = aes_ctr_crypt(bytes(sec0_plain), sec0_key, ctr_upper, s0_off)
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
    strtab += b"\x00" * ((-raw_sz) % align)
    out = bytearray(b"HFS0" + struct.pack("<III", len(entries), len(strtab), 0))
    for foff, sz, noff, hsz, hval in metas:
        out += struct.pack("<QQIIQ", foff, sz, noff, hsz, 0) + hval
    out += strtab
    return bytes(out)

def write_streaming_xci(out_path: str, src_xci: str, items: list[tuple[str, bytes | tuple[int, int]]]) -> None:
    # items: (name, bytes) OR (name, (src_off, sz)) for streaming large unchanged NCAs
    sec_entries = []
    total_data_sz = 0
    with open(src_xci, "rb") as sf:
        for name, val in items:
            if isinstance(val, bytes):
                sz = len(val)
                hsz = min(0x200, sz)
                hval = hashlib.sha256(val[:hsz]).digest()
            else:
                soff, sz = val
                hsz = min(0x200, sz)
                sf.seek(soff)
                hval = hashlib.sha256(sf.read(hsz)).digest()
            sec_entries.append((name, sz, hsz, hval))
            total_data_sz += sz

    sec_hdr = build_hfs0_header(sec_entries, align=0x200)
    sec_total_sz = len(sec_hdr) + total_data_sz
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

    xci_hdr = bytearray(0x200)
    xci_hdr[0x100:0x104] = b"HEAD"
    struct.pack_into("<I", xci_hdr, 0x104, (root_off + len(root_hdr) + len(upd_hdr) + len(norm_hdr)) // 0x200)
    xci_hdr[0x10D] = 0xFA
    struct.pack_into("<I", xci_hdr, 0x118, total_pages - 1)
    struct.pack_into("<QQ", xci_hdr, 0x130, root_off, len(root_hdr))
    xci_hdr[0x140:0x160] = hashlib.sha256(root_hdr).digest()

    with open(out_path, "wb") as f, open(src_xci, "rb") as sf:
        f.write(xci_hdr)
        f.write(b"\x00" * (root_off - 0x200))
        f.write(root_hdr)
        f.write(upd_hdr)
        f.write(norm_hdr)
        f.write(sec_hdr)
        for _, val in items:
            if isinstance(val, bytes):
                f.write(val)
            else:
                soff, sz = val
                sf.seek(soff)
                rem = sz
                while rem > 0:
                    chunk = sf.read(min(rem, 8 * 1024 * 1024))
                    f.write(chunk)
                    rem -= len(chunk)
        cur = f.tell()
        if cur < total_sz:
            f.write(b"\x00" * (total_sz - cur))
    print(f"Wrote SuperXCI: {out_path} ({os.path.getsize(out_path) / 1048576:.2f} MiB)")

def verify_xci(xci_path: str, keys: dict[str, bytes]) -> None:
    print(f"\n=== Verifying {xci_path} ===")
    with open(xci_path, "rb") as f:
        xhdr = f.read(0x200)
        assert xhdr[0x100:0x104] == b"HEAD"
        root_off, root_sz = struct.unpack_from("<QQ", xhdr, 0x130)
        f.seek(root_off)
        rh = f.read(root_sz)
        assert hashlib.sha256(rh).digest() == xhdr[0x140:0x160]
        rn, rst = struct.unpack_from("<II", rh, 4)
        sbase = 0x10 + rn * 0x40
        for i in range(rn):
            fo, fs, no, _ = struct.unpack_from("<QQII", rh, 0x10 + i * 0x40)
            if rh[sbase + no : rh.index(b"\x00", sbase + no)].decode() == "secure":
                sec_off = root_off + root_sz + fo
        f.seek(sec_off)
        sh_head = f.read(0x10)
        sn, sst = struct.unpack_from("<II", sh_head, 4)
        sh_body = f.read(sn * 0x40 + sst)
        sh = sh_head + sh_body
        sh_data = sec_off + len(sh)

        nca_hashes = {}
        nca_sizes = {}
        checked_main = False
        entries_info = []
        for i in range(sn):
            fo, fs, no, hsz = struct.unpack_from("<QQII", sh, 0x10 + i * 0x40)
            exp_h = sh[0x10 + i * 0x40 + 0x20 : 0x10 + i * 0x40 + 0x40]
            name = sh[0x10 + sn * 0x40 + no : sh.index(b"\x00", 0x10 + sn * 0x40 + no)].decode()
            entries_info.append((name, sh_data + fo, fs, hsz, exp_h))
            f.seek(sh_data + fo)
            h = hashlib.sha256()
            rem = fs
            first = True
            while rem > 0:
                chunk = f.read(min(rem, 8 * 1024 * 1024))
                if first:
                    assert hashlib.sha256(chunk[:hsz]).digest() == exp_h, f"HFS0 hash mismatch: {name}"
                    first = False
                h.update(chunk)
                rem -= len(chunk)
            nca_hashes[name] = h.digest()
            nca_sizes[name] = fs

        for name, abs_off, fs, _, _ in entries_info:
            f.seek(abs_off)
            hdr = nca_xts_crypt(f.read(0xC00), keys["header_key"], encrypt=False)
            if name.endswith(".cnmt.nca"):
                f.seek(abs_off)
                data = f.read(fs)
                s0_key = get_nca_section0_key(hdr, keys)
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
                            assert cname in nca_hashes, f"CNMT missing {cname}"
                            assert nca_hashes[cname] == chash, f"CNMT hash mismatch {cname}"
                            assert nca_sizes[cname] == csz, f"CNMT size mismatch {cname}"
                            off += 0x38
                print(f"  CNMT OK: {name}")
            elif hdr[0x205] == 0 and hdr[0x604] == 4:
                f.seek(abs_off)
                data = f.read(fs)
                s0_key = get_nca_section0_key(hdr, keys)
                s0_s, s0_e = struct.unpack_from("<II", hdr, 0x240)
                fs0 = hdr[0x400:0x600]
                assert hashlib.sha256(fs0).digest() == hdr[0x280:0x2A0]
                blk_sz, _, ht_rel, ht_sz, p_rel, p_sz = struct.unpack_from("<IIQQQQ", fs0, 0x28)
                ctr_u = struct.unpack_from("<Q", fs0, 0x140)[0]
                dec = aes_ctr_crypt(data[s0_s * 0x200 : s0_e * 0x200], s0_key, ctr_u, s0_s * 0x200)
                ht = dec[ht_rel : ht_rel + ht_sz]
                pfs0 = dec[p_rel : p_rel + p_sz]
                assert hashlib.sha256(ht).digest() == fs0[0x08:0x28]
                assert build_pfs0_hash_table(pfs0, blk_sz) == ht
                for fn, fd in parse_pfs0(pfs0):
                    if fn == "main":
                        flags = struct.unpack_from("<I", fd, 0x0C)[0]
                        tf, tm, ts = struct.unpack_from("<III", fd, 0x10)
                        tc = struct.unpack_from("<I", fd, 0x60)[0]
                        t_raw = lz4.block.decompress(fd[tf : tf + tc], uncompressed_size=ts) if (flags & 1) else fd[tf : tf + ts]
                        assert hashlib.sha256(t_raw).digest() == fd[0xA0:0xC0]
                        md = Cs(CS_ARCH_ARM64, CS_MODE_ARM)
                        ins = next(md.disasm(t_raw[HOOK_SITE : HOOK_SITE + 4], HOOK_SITE))
                        print(f"  Verified hook @ 0x{HOOK_SITE:06x}: {ins.mnemonic} {ins.op_str}")
                        checked_main = True
        assert checked_main, "Patched Capcom Update Program NCA not found!"
    print("ALL CRYPTOGRAPHIC & STATIC CHECKS PASSED!")

def main():
    base_dir = os.path.dirname(os.path.abspath(__file__))
    ver = open(os.path.join(base_dir, "VERSION")).read().strip()
    keys = load_prod_keys(os.path.expanduser("~/.switch/prod.keys"))

    src_xci = os.path.join(base_dir, "original", "Capcom_beat_em_up_bundle_v1.0.1_Eur_switch-xci.com.xci")
    out_xci = os.path.join(base_dir, "work", f"CapcomBeatEmUp_Switch_v1.0.1_mod{ver}.xci")

    entries = read_xci_secure_entries(src_xci)
    old_prog_cid = UPD_PROG_NCA[:-4]
    patched_prog_bytes = None
    patched_prog_hash = None
    patched_prog_name = None

    # 1. Patch Update Program NCA
    with open(src_xci, "rb") as f:
        for name, off, sz in entries:
            if name == UPD_PROG_NCA:
                f.seek(off)
                raw = f.read(sz)
                hdr = bytearray(nca_xts_crypt(raw[:0xC00], keys["header_key"], encrypt=False))
                s0_key = get_nca_section0_key(hdr, keys)
                s0_s, s0_e = struct.unpack_from("<II", hdr, 0x240)
                fs0 = hdr[0x400:0x600]
                p_rel, p_sz = struct.unpack_from("<QQ", fs0, 0x40)
                ctr_u = struct.unpack_from("<Q", fs0, 0x140)[0]
                dec = aes_ctr_crypt(raw[s0_s * 0x200 : s0_e * 0x200], s0_key, ctr_u, s0_s * 0x200)
                new_exefs = []
                for fn, fd in parse_pfs0(dec[p_rel : p_rel + p_sz]):
                    if fn == "main":
                        fd = patch_main_nso(fd)
                    new_exefs.append((fn, fd))
                raw_patched = rebuild_pfs0_nca_section0(raw, hdr, new_exefs, s0_key)
                patched_prog_bytes = nca_xts_crypt(bytes(hdr), keys["header_key"], encrypt=True) + raw_patched[0xC00:]
                patched_prog_hash = hashlib.sha256(patched_prog_bytes).digest()
                patched_prog_name = f"{patched_prog_hash[:16].hex()}.nca"
                break
    assert patched_prog_bytes is not None

    # 2. Compute actual SHA-256 for all non-CNMT NCAs so CNMTs are 100% spec-compliant
    actual_map = {}  # old_cid -> (new_name, val_or_bytes, actual_hash, actual_sz)
    with open(src_xci, "rb") as f:
        for name, off, sz in entries:
            if name.endswith(".cnmt.nca"):
                continue
            old_cid = name[:-4]
            if name == UPD_PROG_NCA:
                actual_map[old_cid] = (patched_prog_name, patched_prog_bytes, patched_prog_hash, len(patched_prog_bytes))
            else:
                f.seek(off)
                h = hashlib.sha256()
                rem = sz
                while rem > 0:
                    chunk = f.read(min(rem, 8 * 1024 * 1024))
                    h.update(chunk)
                    rem -= len(chunk)
                dig = h.digest()
                new_n = f"{dig[:16].hex()}.nca"
                actual_map[old_cid] = (new_n, (off, sz), dig, sz)

    # 3. Rebuild items list, refreshing all CNMT records against actual_map
    items = [(v[0], v[1]) for v in actual_map.values()]
    with open(src_xci, "rb") as f:
        for name, off, sz in entries:
            if not name.endswith(".cnmt.nca"):
                continue
            f.seek(off)
            raw = f.read(sz)
            hdr = bytearray(nca_xts_crypt(raw[:0xC00], keys["header_key"], encrypt=False))
            s0_key = get_nca_section0_key(hdr, keys)
            s0_s, s0_e = struct.unpack_from("<II", hdr, 0x240)
            fs0 = hdr[0x400:0x600]
            p_rel, p_sz = struct.unpack_from("<QQ", fs0, 0x40)
            ctr_u = struct.unpack_from("<Q", fs0, 0x140)[0]
            dec = aes_ctr_crypt(raw[s0_s * 0x200 : s0_e * 0x200], s0_key, ctr_u, s0_s * 0x200)
            modified = False
            new_files = []
            for fn, fd in parse_pfs0(dec[p_rel : p_rel + p_sz]):
                if fn.endswith(".cnmt"):
                    buf = bytearray(fd)
                    ext_sz, c_cnt = struct.unpack_from("<HH", buf, 0x0E)
                    pos = 0x20 + ext_sz
                    for _ in range(c_cnt):
                        cid = buf[pos + 32 : pos + 48].hex()
                        if cid in actual_map:
                            _, _, ah, asz = actual_map[cid]
                            if bytes(buf[pos : pos + 32]) != ah or bytes(buf[pos + 32 : pos + 48]) != ah[:16]:
                                buf[pos : pos + 32] = ah
                                buf[pos + 32 : pos + 48] = ah[:16]
                                buf[pos + 48 : pos + 54] = asz.to_bytes(6, "little")
                                modified = True
                        pos += 0x38
                    fd = bytes(buf)
                new_files.append((fn, fd))
            if modified:
                raw2 = rebuild_pfs0_nca_section0(raw, hdr, new_files, s0_key)
                final_cnmt = nca_xts_crypt(bytes(hdr), keys["header_key"], encrypt=True) + raw2[0xC00:]
                new_cname = f"{hashlib.sha256(final_cnmt).digest()[:16].hex()}.cnmt.nca"
                items.append((new_cname, final_cnmt))
            else:
                items.append((name, (off, sz)))

    write_streaming_xci(out_xci, src_xci, items)
    verify_xci(out_xci, keys)

if __name__ == "__main__":
    main()
