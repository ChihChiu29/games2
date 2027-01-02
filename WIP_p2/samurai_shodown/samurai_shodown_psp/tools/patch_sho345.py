#!/usr/bin/env python3
"""
patch_sho345.py - 68000 ROM patches for Samurai Shodown III, IV, V, and V Special:
  - Skip Neo Geo BIOS eyecatcher animation (header byte 0x114 -> 0x02)
  - Flat-ish CPU difficulty curve across all 8 selectable Difficulty levels (1..8)
  - Live-seeded randomized arcade opponents (mixing 60Hz VBlank counter $10fd0f.l)
    * Never touches player Slash vs. Bust choice!
  - Endless Survival mode (hold D / Triangle when confirming character into Stage 1)
  - Full Capstone 68000 disassembly + branch-target boundary verification
"""

import struct
from capstone import Cs, CS_ARCH_M68K, CS_MODE_M68K_000


LEVEL_CURVES_0_15 = [
    (1,  3),   # Level 1 (Very Easy)
    (3,  5),   # Level 2 (Easy)
    (4,  7),   # Level 3 (Medium-Easy)
    (6,  9),   # Level 4 (Normal)
    (8,  11),  # Level 5 (Medium-Hard)
    (10, 13),  # Level 6 (Hard)
    (12, 14),  # Level 7 (Very Hard)
    (14, 15),  # Level 8 (Master)
]

# SamSho IV maps $d4(a4) through table 8 (0x4ac840) -> table 9 (0x4acb40), where $d4 <= 4
# yields $d5 <= 3 (all-zero action probability -> passive/idle CPU!). Keep $d4 >= 5 on Stage 0!
SHO4_LEVEL_CURVES_0_15 = [
    (5,  6),   # Level 1 (Very Easy) - actually moves & fights gently
    (6,  8),   # Level 2 (Easy)
    (7,  9),   # Level 3 (Medium-Easy)
    (8,  11),  # Level 4 (Normal) - original Stage 3..7 sweet spot right from Stage 1
    (9,  12),  # Level 5 (Medium-Hard)
    (11, 13),  # Level 6 (Hard)
    (12, 14),  # Level 7 (Very Hard)
    (14, 15),  # Level 8 (Master)
]


class Asm68k:
    """Tiny 68000 emitter with named labels so branch offsets can NEVER be off by 2!"""
    def __init__(self, base_va):
        self.base = base_va
        self.buf = bytearray()
        self.labels = {}
        self.fixups = []  # (offset_of_branch_word, opcode_hi_byte, label_name)

    def label(self, name):
        self.labels[name] = len(self.buf)

    def emit(self, fmt, *args):
        self.buf += struct.pack(fmt, *args)

    def bcc(self, op_hi, target_label):
        self.fixups.append((len(self.buf), op_hi, target_label))
        self.buf += b"\x00\x00"

    def finish(self):
        for off, op_hi, name in self.fixups:
            tgt = self.labels[name]
            rel = tgt - (off + 2)
            assert -128 <= rel <= 127 and rel != 0 and (rel & 1) == 0, (
                f"Invalid short branch to {name}: rel={rel} at {self.base+off:#x}"
            )
            struct.pack_into(">H", self.buf, off, (op_hi << 8) | (rel & 0xff))
        return bytes(self.buf)


def _flatten_4byte_stage_table(be, foff, num_stages=9, curves=LEVEL_CURVES_0_15):
    patched = 0
    for stg in range(num_stages):
        t = stg / float(max(1, num_stages - 1))
        for lvl in range(8):
            lo, hi = curves[lvl]
            base = round(lo + (hi - lo) * t)
            vals = [
                max(0, min(15, base - 1)),
                max(0, min(15, base)),
                max(0, min(15, base)),
                max(0, min(15, base + 1)),
            ]
            off = foff + stg * 32 + lvl * 4
            be[off : off + 4] = bytes(vals)
            patched += 4
    return patched


def _verify_disasm(be, label, ranges):
    md = Cs(CS_ARCH_M68K, CS_MODE_M68K_000)
    print(f"\n=== [VERIFY] {label} ===")
    for start, end in ranges:
        insns = list(md.disasm(bytes(be[start:end]), start))
        addrs = {ins.address for ins in insns}
        assert insns and (insns[-1].address + insns[-1].size == end), (
            f"Disasm did not cleanly cover {start:#x}..{end:#x} in {label}!"
        )
        print(f"  -- {start:#06x}..{end:#06x} --")
        for ins in insns:
            assert ins.mnemonic != "dc.w", f"Invalid 68k opcode at {ins.address:#x} in {label}!"
            # Verify every short branch inside the range lands on a valid instruction boundary!
            if ins.mnemonic in ("bra.b", "beq.b", "bne.b", "bhi.b", "bls.b", "bcc.b", "bcs.b", "blt.b", "bge.b") and ins.op_str.startswith("$"):
                tgt = int(ins.op_str[1:], 16)
                if start <= tgt < end:
                    assert tgt in addrs, f"Branch at {ins.address:#x} lands mid-instruction ({tgt:#x}) in {label}!"
            print(f"    {ins.address:#06x}: {ins.mnemonic:10s} {ins.op_str}")


# ---------------------------------------------------------------------------
# 1. Samurai Shodown III (sho3.ppr)
# ---------------------------------------------------------------------------
def patch_sho3(be):
    assert be[0x114] == 0x00, f"sho3: expected eye=0x00, got {be[0x114]:#x}"
    be[0x114] = 0x02

    diff_off = 0x0ff718
    for lvl in range(8):
        lo, hi = LEVEL_CURVES_0_15[lvl]
        for stg in range(12):
            base = round(lo + (hi - lo) * (stg / 11.0))
            be[diff_off + lvl * 32 + stg * 2] = max(0, min(15, base))
            be[diff_off + lvl * 32 + stg * 2 + 1] = max(0, min(15, base + 1))

    assert be[0xa98e:0xa994] == bytes.fromhex("4eb900012620"), "sho3: unexpected bytes at 0xa98e"
    assert be[0xa940:0xa948] == bytes.fromhex("0c42000b6500000a"), "sho3: unexpected bytes at 0xa940"

    cave_rng = 0x0fd1a0
    cave_surv = 0x0fd1f0
    assert all(b == 0 for b in be[cave_rng : cave_rng + 0xa0]), "sho3: cave 0xfd1a0 not zero!"

    a = Asm68k(cave_rng)
    a.emit(">HH", 0x0c42, 0x0001)                # cmpi.w #1, d2 (first match has player's own bit set)
    a.bcc(0x66, "do_rng")                        # bne.b do_rng
    a.emit(">HHH", 0x082d, 0x0007, 0x047c)       # btst.b #7, $47c(a5) (bit 15 of $47c.w = Wave 2+ Survival marker)
    a.bcc(0x66, "do_rng")                        # bne.b do_rng (Wave 2+: keep Survival flag intact!)
    a.emit(">HI", 0x4239, 0x0010eff0)            # clr.b $10eff0.l
    a.emit(">HHI", 0x0839, 0x0007, 0x0010fd96)   # btst #7, $10fd96.l (P1 D button)
    a.bcc(0x67, "do_rng")                        # beq.b do_rng
    a.emit(">HHI", 0x13fc, 0x0001, 0x0010eff0)   # move.b #1, $10eff0.l
    a.label("do_rng")
    a.emit(">HI", 0x4eb9, 0x00012620)            # jsr $12620.l
    a.emit(">HI", 0xd039, 0x0010fd0f)            # add.b $10fd0f.l, d0
    a.emit(">HI", 0xd039, 0x0010eff1)            # add.b $10eff1.l, d0
    a.emit(">HI", 0x5a39, 0x0010eff1)            # addq.b #5, $10eff1.l
    a.emit(">HI", 0x0280, 0x0000ffff)            # andi.l #$ffff, d0
    a.emit(">H", 0x4e75)                         # rts
    c1 = a.finish()
    assert len(c1) <= 0x50
    be[cave_rng : cave_rng + len(c1)] = c1
    be[0xa98e : 0xa994] = struct.pack(">HI", 0x4eb9, cave_rng)

    b = Asm68k(cave_surv)
    b.emit(">HH", 0x0c42, 0x000b)                # cmpi.w #$b, d2
    b.bcc(0x64, "check_surv")                    # bcc.b check_surv
    b.emit(">HI", 0x4ef9, 0x0000a950)            # jmp $a950.l (normal match)
    b.label("check_surv")
    b.emit(">HI", 0x4a39, 0x0010eff0)            # tst.b $10eff0.l
    b.bcc(0x67, "boss")                          # beq.b boss
    b.emit(">HHH", 0x3b7c, 0x8000, 0x047c)       # move.w #$8000, $47c(a5) (reset defeated bits 0..11 + mark bit 15 = Wave 2+)
    b.emit(">HI", 0x4ef9, 0x0000a96c)            # jmp $a96c.l (fresh wave!)
    b.label("boss")
    b.emit(">HI", 0x4ef9, 0x0000a948)            # jmp $a948.l (normal Zankuro)
    c2 = b.finish()
    be[cave_surv : cave_surv + len(c2)] = c2
    be[0xa940 : 0xa948] = struct.pack(">HIH", 0x4ef9, cave_surv, 0x4e71)

    _verify_disasm(be, "SamSho III (sho3.ppr)", [
        (0xa940, 0xa948), (0xa98e, 0xa994),
        (cave_rng, cave_rng + len(c1)), (cave_surv, cave_surv + len(c2)),
    ])
    print("[SHO3] Patched: BIOS skip (0x114=2), flattened difficulty (0xff718), live RNG + Endless Survival")


# ---------------------------------------------------------------------------
# 2. Samurai Shodown IV (sho4.ppr)
# ---------------------------------------------------------------------------
def patch_sho4(be):
    assert be[0x114] == 0x00, f"sho4: expected eye=0x00, got {be[0x114]:#x}"
    be[0x114] = 0x02

    n = _flatten_4byte_stage_table(be, 0x4ac720, num_stages=9, curves=SHO4_LEVEL_CURVES_0_15)

    # Also flatten sho4's two stage-indexed AI idle/action cooldown tables (0x30f98 & 0x31060)
    # so Stage 0 and Stage 1 opponents don't sleep 2.5x longer than later stages!
    orig_t1 = [3072, 2816, 2560, 2304, 2048, 1792, 1536, 1536, 1280, 1280]
    flat_t1 = [1792, 1792, 1664, 1664, 1536, 1536, 1408, 1408, 1280, 1280]
    cur_t1 = list(struct.unpack_from(">10H", be, 0x30f98))
    assert cur_t1 == orig_t1, f"sho4: unexpected AI timer table at 0x30f98: {cur_t1}"
    struct.pack_into(">10H", be, 0x30f98, *flat_t1)

    orig_t2 = [1280, 1024, 768, 768, 512, 512, 512, 512, 512, 512]
    flat_t2 = [640, 640, 640, 576, 512, 512, 512, 512, 512, 512]
    cur_t2 = list(struct.unpack_from(">10H", be, 0x31060))
    assert cur_t2 == orig_t2, f"sho4: unexpected AI timer table at 0x31060: {cur_t2}"
    struct.pack_into(">10H", be, 0x31060, *flat_t2)

    assert be[0xcdac:0xcdb2] == bytes.fromhex("0c2d0006036a"), "sho4: unexpected bytes at 0xcdac"
    assert be[0xd148:0xd156] == bytes.fromhex("522d036a0c2d0009036a67000052"), "sho4: unexpected bytes at 0xd148"

    cave_opp = 0x0ffd00
    cave_surv = 0x0ffda0
    tbl_va = 0x0ffde0
    assert all(b == 0xff for b in be[cave_opp : cave_opp + 0x100]), "sho4: cave 0xffd00 not 0xFF!"

    roster17 = bytes([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 15, 16, 17])
    be[tbl_va : tbl_va + 17] = roster17

    a = Asm68k(cave_opp)
    a.emit(">HH", 0x4a2d, 0x036a)                # tst.b $36a(a5) (stage == 0?)
    a.bcc(0x66, "check_boss")                    # bne.b check_boss
    a.emit(">HI", 0x4239, 0x0010eff0)            # clr.b $10eff0.l
    a.emit(">HHI", 0x0839, 0x0007, 0x0010fd96)   # btst #7, $10fd96.l
    a.bcc(0x67, "check_boss")                    # beq.b check_boss
    a.emit(">HHI", 0x13fc, 0x0001, 0x0010eff0)   # move.b #1, $10eff0.l
    a.label("check_boss")
    a.emit(">HI", 0x4a39, 0x0010eff0)            # tst.b $10eff0.l
    a.bcc(0x66, "setup_pick")                    # bne.b setup_pick (Survival: all random, preserving a3!)
    a.emit(">HHH", 0x0c2d, 0x0007, 0x036a)       # cmpi.b #7, $36a(a5)
    a.bcc(0x66, "chk_b8")                        # bne.b chk_b8
    a.emit(">HH", 0x12bc, 0x000d)                # move.b #$0d, (a1) (Zankuro)
    a.emit(">H", 0x4212)                         # clr.b (a2)
    a.emit(">H", 0x4e75)                         # rts
    a.label("chk_b8")
    a.emit(">HHH", 0x0c2d, 0x0008, 0x036a)       # cmpi.b #8, $36a(a5)
    a.bcc(0x66, "setup_pick")                    # bne.b setup_pick
    a.emit(">HH", 0x12bc, 0x000b)                # move.b #$0b, (a1) (Amakusa)
    a.emit(">H", 0x4212)                         # clr.b (a2)
    a.emit(">H", 0x4e75)                         # rts
    a.label("setup_pick")
    a.emit(">H", 0x2f0b)                         # move.l a3, -(sp) (preserve caller a3)
    a.emit(">HI", 0x47f9, tbl_va)                # lea tbl_va.l, a3
    a.label("pick_loop")
    a.emit(">HI", 0x4eb9, 0x0000166c)            # jsr $166c.l (sho4 PRNG)
    a.emit(">HI", 0xd039, 0x0010fd0f)            # add.b $10fd0f.l, d0
    a.emit(">HI", 0xd039, 0x0010eff1)            # add.b $10eff1.l, d0
    a.emit(">HI", 0x5a39, 0x0010eff1)            # addq.b #5, $10eff1.l
    a.emit(">HI", 0x0280, 0x000000ff)            # andi.l #$ff, d0
    a.emit(">H", 0x3200)                         # move.w d0, d1
    a.emit(">HH", 0x0241, 0x0001)                # andi.w #1, d1
    a.emit(">H", 0x1481)                         # move.b d1, (a2) (random CPU Slash/Bust)
    a.emit(">HH", 0x80fc, 0x0011)                # divu.w #17, d0
    a.emit(">H", 0x4840)                         # swap d0
    a.emit(">HH", 0x1033, 0x0000)                # move.b (a3, d0.w), d0
    a.emit(">H", 0xb010)                         # cmp.b (a0), d0 (avoid player mirror)
    a.bcc(0x67, "pick_loop")                     # beq.b pick_loop
    a.emit(">H", 0x265f)                         # move.l (sp)+, a3 (restore caller a3)
    a.emit(">H", 0x1280)                         # move.b d0, (a1)
    a.emit(">H", 0x4e75)                         # rts
    c1 = a.finish()
    assert len(c1) <= 0xa0, f"sho4 c1 too large: {len(c1)}"
    be[cave_opp : cave_opp + len(c1)] = c1
    be[0xcdac : 0xcdb2] = struct.pack(">HI", 0x4ef9, cave_opp)

    b = Asm68k(cave_surv)
    b.emit(">HH", 0x522d, 0x036a)                # addq.b #1, $36a(a5)
    b.emit(">HHH", 0x0c2d, 0x0009, 0x036a)       # cmpi.b #9, $36a(a5)
    b.bcc(0x66, "cont")                          # bne.b cont
    b.emit(">HI", 0x4a39, 0x0010eff0)            # tst.b $10eff0.l
    b.bcc(0x67, "end_arc")                       # beq.b end_arc
    b.emit(">HHH", 0x1b7c, 0x0001, 0x036a)       # move.b #1, $36a(a5) (Survival wrap to stage 1 so stage 0 D-check is not re-triggered!)
    b.bcc(0x60, "cont")                          # bra.b cont
    b.label("end_arc")
    b.emit(">HI", 0x4ef9, 0x0000d1a6)            # jmp $d1a6.l
    b.label("cont")
    b.emit(">HI", 0x4ef9, 0x0000d156)            # jmp $d156.l
    c2 = b.finish()
    assert len(c2) <= 0x40
    be[cave_surv : cave_surv + len(c2)] = c2
    be[0xd148 : 0xd14e] = struct.pack(">HI", 0x4ef9, cave_surv)
    be[0xd14e : 0xd156] = b"\x4e\x71" * 4

    _verify_disasm(be, "SamSho IV (sho4.ppr)", [
        (0xcdac, 0xcdb2), (0xd148, 0xd156),
        (cave_opp, cave_opp + len(c1)), (cave_surv, cave_surv + len(c2)),
    ])
    print(f"[SHO4] Patched: BIOS skip (0x114=2), flattened difficulty (0x4ac720, {n}B), full 17-fighter RNG + Endless Survival")


# ---------------------------------------------------------------------------
# 3. Samurai Shodown V (sho5.ppr)
# ---------------------------------------------------------------------------
def patch_sho5(be):
    assert be[0x114] in (0x00, 0x01), f"sho5: unexpected eye={be[0x114]:#x}"
    be[0x114] = 0x02

    n = _flatten_4byte_stage_table(be, 0x7d8f88, num_stages=9)

    assert be[0x10862:0x10868] == bytes.fromhex("4240102d0322"), "sho5: unexpected bytes at 0x10862"
    assert be[0x10d8a:0x10d98] == bytes.fromhex("522d036c0c2d000a036c6700004c"), "sho5: unexpected bytes at 0x10d8a"

    cave_opp = 0x0ffd00
    cave_surv = 0x0ffd80
    tbl_va = 0x0ffdc0
    assert all(b == 0xff for b in be[cave_opp : cave_opp + 0xe0]), "sho5: cave 0xffd00 not 0xFF!"

    roster21 = bytes([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 14, 15, 16, 17, 18, 22, 23, 24, 25])
    be[tbl_va : tbl_va + 21] = roster21

    a = Asm68k(cave_opp)
    a.emit(">HH", 0x4a2d, 0x036c)                # tst.b $36c(a5) (stage == 0?)
    a.bcc(0x66, "setup_tbl")                     # bne.b setup_tbl
    a.emit(">HI", 0x4239, 0x0010eff0)            # clr.b $10eff0.l
    a.emit(">HHI", 0x0839, 0x0007, 0x0010fd96)   # btst #7, $10fd96.l
    a.bcc(0x67, "setup_tbl")                     # beq.b setup_tbl
    a.emit(">HHI", 0x13fc, 0x0001, 0x0010eff0)   # move.b #1, $10eff0.l
    a.label("setup_tbl")
    a.emit(">H", 0x2f09)                         # move.l a1, -(sp) (preserve caller a1)
    a.emit(">HI", 0x41f9, tbl_va)                # lea tbl_va.l, a0
    a.emit(">HI", 0x43f9, 0x000108d8)            # lea $108d8.l, a1
    a.label("pick_loop")
    a.emit(">HI", 0x4eb9, 0x00002922)            # jsr $2922.l
    a.emit(">HI", 0xd039, 0x0010fd0f)            # add.b $10fd0f.l, d0
    a.emit(">HI", 0xd039, 0x0010eff1)            # add.b $10eff1.l, d0
    a.emit(">HI", 0x5a39, 0x0010eff1)            # addq.b #5, $10eff1.l
    a.emit(">HI", 0x0280, 0x000000ff)            # andi.l #$ff, d0
    a.emit(">HH", 0x80fc, 0x0015)                # divu.w #21, d0
    a.emit(">H", 0x4840)                         # swap d0
    a.emit(">HH", 0x1030, 0x0000)                # move.b (a0, d0.w), d0
    a.emit(">HI", 0x0280, 0x000000ff)            # andi.l #$ff, d0
    a.emit(">H", 0x3200)                         # move.w d0, d1
    a.emit(">H", 0xd241)                         # add.w d1, d1
    a.emit(">H", 0xd241)                         # add.w d1, d1
    a.emit(">HH", 0x2231, 0x1000)                # move.l (a1, d1.w), d1
    a.emit(">H", 0xc282)                         # and.l d2, d1
    a.bcc(0x66, "pick_loop")                     # bne.b pick_loop
    a.emit(">H", 0x225f)                         # move.l (sp)+, a1 (restore caller a1)
    a.emit(">HI", 0x4ef9, 0x000108b6)            # jmp $108b6.l
    c1 = a.finish()
    assert len(c1) <= 0x80, f"sho5 c1 too large: {len(c1)}"
    be[cave_opp : cave_opp + len(c1)] = c1
    be[0x10862 : 0x10868] = struct.pack(">HI", 0x4ef9, cave_opp)

    b = Asm68k(cave_surv)
    b.emit(">HH", 0x522d, 0x036c)                # addq.b #1, $36c(a5)
    b.emit(">HHH", 0x0c2d, 0x000a, 0x036c)       # cmpi.b #10, $36c(a5)
    b.bcc(0x66, "cont")                          # bne.b cont
    b.emit(">HI", 0x4a39, 0x0010eff0)            # tst.b $10eff0.l
    b.bcc(0x67, "end_arc")                       # beq.b end_arc
    b.emit(">HHH", 0x1b7c, 0x0001, 0x036c)       # move.b #1, $36c(a5) (Survival wrap to stage 1 so stage 0 D-check is not re-triggered!)
    b.bcc(0x60, "cont")                          # bra.b cont
    b.label("end_arc")
    b.emit(">HI", 0x4ef9, 0x00010de2)            # jmp $10de2.l
    b.label("cont")
    b.emit(">HI", 0x4ef9, 0x00010d98)            # jmp $10d98.l
    c2 = b.finish()
    assert len(c2) <= 0x40
    be[cave_surv : cave_surv + len(c2)] = c2
    be[0x10d8a : 0x10d90] = struct.pack(">HI", 0x4ef9, cave_surv)
    be[0x10d90 : 0x10d98] = b"\x4e\x71" * 4

    _verify_disasm(be, "SamSho V (sho5.ppr)", [
        (0x10862, 0x10868), (0x10d8a, 0x10d98),
        (cave_opp, cave_opp + len(c1)), (cave_surv, cave_surv + len(c2)),
    ])
    print(f"[SHO5] Patched: BIOS skip (0x114=2), flattened difficulty (0x7d8f88, {n}B), full 21-fighter RNG + Endless Survival")


# ---------------------------------------------------------------------------
# 4. Samurai Shodown V Special (sho5s.ppr)
# ---------------------------------------------------------------------------
def patch_sho5s(be):
    assert be[0x114] in (0x00, 0x01), f"sho5s: unexpected eye={be[0x114]:#x}"
    be[0x114] = 0x02

    n = _flatten_4byte_stage_table(be, 0x7d8f88, num_stages=9)

    assert be[0x109fa:0x10a00] == bytes.fromhex("4eb900002922"), "sho5s: unexpected bytes at 0x109fa"
    assert be[0x10ef0:0x10efe] == bytes.fromhex("522d036c0c2d000a036c6c000050"), "sho5s: unexpected bytes at 0x10ef0"

    cave_rng = 0x0ffd00
    cave_surv = 0x0ffd50
    assert all(b == 0xff for b in be[cave_rng : cave_rng + 0x90]), "sho5s: cave 0xffd00 not 0xFF!"

    a = Asm68k(cave_rng)
    a.emit(">HH", 0x4a2d, 0x036c)                # tst.b $36c(a5) (stage == 0?)
    a.bcc(0x66, "do_rng")                        # bne.b do_rng
    a.emit(">HI", 0x4239, 0x0010eff0)            # clr.b $10eff0.l
    a.emit(">HHI", 0x0839, 0x0007, 0x0010fd96)   # btst #7, $10fd96.l
    a.bcc(0x67, "do_rng")                        # beq.b do_rng
    a.emit(">HHI", 0x13fc, 0x0001, 0x0010eff0)   # move.b #1, $10eff0.l
    a.label("do_rng")
    a.emit(">HI", 0x4eb9, 0x00002922)            # jsr $2922.l
    a.emit(">HI", 0xd039, 0x0010fd0f)            # add.b $10fd0f.l, d0
    a.emit(">HI", 0xd039, 0x0010eff1)            # add.b $10eff1.l, d0
    a.emit(">HI", 0x5a39, 0x0010eff1)            # addq.b #5, $10eff1.l
    a.emit(">H", 0x4e75)                         # rts
    c1 = a.finish()
    assert len(c1) <= 0x50
    be[cave_rng : cave_rng + len(c1)] = c1
    be[0x109fa : 0x10a00] = struct.pack(">HI", 0x4eb9, cave_rng)

    b = Asm68k(cave_surv)
    b.emit(">HHH", 0x0c2d, 0x000a, 0x036c)       # cmpi.b #10, $36c(a5)
    b.bcc(0x6d, "cont")                          # blt.b cont
    b.emit(">HI", 0x4a39, 0x0010eff0)            # tst.b $10eff0.l
    b.bcc(0x67, "end_arc")                       # beq.b end_arc
    b.emit(">HHH", 0x1b7c, 0x0001, 0x036c)       # move.b #1, $36c(a5) (Survival wrap to stage 1 so stage 0 D-check is not re-triggered!)
    b.bcc(0x60, "cont")                          # bra.b cont
    b.label("end_arc")
    b.emit(">HI", 0x4ef9, 0x00010f4c)            # jmp $10f4c.l
    b.label("cont")
    b.emit(">HI", 0x4ef9, 0x00010efe)            # jmp $10efe.l
    c2 = b.finish()
    assert len(c2) <= 0x40
    be[cave_surv : cave_surv + len(c2)] = c2
    # Hook at 0x10ef4 (keeping 0x10ef0: addq.b #1, $36c(a5) intact so 0x10eee: bra.b $10ef4 lands on a valid instruction!)
    be[0x10ef4 : 0x10efa] = struct.pack(">HI", 0x4ef9, cave_surv)
    be[0x10efa : 0x10efe] = b"\x4e\x71" * 2

    _verify_disasm(be, "SamSho V Special (sho5s.ppr)", [
        (0x109fa, 0x10a00), (0x10ef0, 0x10efe),
        (cave_rng, cave_rng + len(c1)), (cave_surv, cave_surv + len(c2)),
    ])
    print(f"[SHO5S] Patched: BIOS skip (0x114=2), flattened difficulty (0x7d8f88, {n}B), live RNG + Endless Survival")
