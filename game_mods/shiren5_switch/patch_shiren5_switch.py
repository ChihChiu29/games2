#!/usr/bin/env python3
"""
Shiren the Wanderer 5 Plus (Nintendo Switch, TitleID 01001960101C6000, JP v1.0.0)
ExeFS IPS32 QoL Patcher.

Target NSO `main` Build ID: 49376F1A3073E2CB971E83F0C9DCC1898314F873

Features (matching Shiren 5 NDS QoL mod):
  1. No Night Mode (ALL dungeons, INCLUDING night-only / story night floors):
     - InitFloorDayNight (0x091360): disables forced night events/dungeons and
       forces Mode 0 (Always Day) with daytime lighting and Sun/Moon HUD hidden.
     - UpdateDayNight (0x09A420): forces floor mode 0 so Day never ticks to Night
       (existing mid-Night saves tick back to Day cleanly and stay Day forever).
  2. 3x Gold (Gitan) Earn:
     - DungeonCharacter::AddGitan (0x0FAB98) & SaveData::AddCarriedGitan (0x148C68):
       multiplies positive Gitan gains by 3x; spending/withdrawals untouched.
  3. 3x Backpack Size (72 slots / 9 pages):
     - Expands ItemBag allocation from 0xE8 -> 0x328 (0xE8 + 72 * 8) at all 3
       `new ItemBag` sites (0x07C7F4, 0x07CEBC, 0x07CEDC).
     - ItemBag::ItemBag (0x16A67C): points ptr_array to `this + 0xE8` with
       capacity 72 (0x48), keeping `this + 0xE0` intact.
     - ItemBag::Deserialize (0x16D92C, 0x16DA00, 0x16DA3C) & Serialize (0x16DBC4,
       0x16DC00): auto-upgrades existing 24-slot saves to 72 slots, bounds-checks
       equipped bracelet indices against item_count, and uses 0xFF sentinel.
  4. Instant Conversation, Cutscene & Opening Skip:
     - Opening Movie (0x0785C0, 0x078600): removes 500ms lock and two-stage press
       requirement so pressing any button immediately skips the opening movie.
     - Dialogue Fast-Forward (0x089840 IsMessageAdvance): enables hold-to-advance
       for L / R / X / B (0x0702) regardless of settings; stops cleanly at choices.
     - Cutscene / Opening WaitFrames (0x086890): holding L / R / X (0x0700)
       outside dungeons (scene_id != 1) collapses scripted waits to 1 frame.
"""

import argparse
import os
import struct
import sys

BUILD_ID = "49376F1A3073E2CB971E83F0C9DCC1898314F873"
NSO_HEADER_SIZE = 0x100  # IPS32 offsets are relative to the uncompressed NSO (header + .text)

# ---- ARM64 Encoders ----

NOP = 0xD503201F
RET = 0xD65F03C0


def enc_b(src: int, dst: int) -> int:
    rel = dst - src
    assert (rel & 3) == 0 and -(1 << 27) <= rel < (1 << 27)
    return 0x14000000 | ((rel >> 2) & 0x03FFFFFF)


def enc_bl(src: int, dst: int) -> int:
    rel = dst - src
    assert (rel & 3) == 0 and -(1 << 27) <= rel < (1 << 27)
    return 0x94000000 | ((rel >> 2) & 0x03FFFFFF)


def enc_bcond(src: int, dst: int, cond: int) -> int:
    rel = dst - src
    assert (rel & 3) == 0 and -(1 << 20) <= rel < (1 << 20)
    return 0x54000000 | (((rel >> 2) & 0x7FFFF) << 5) | (cond & 0xF)


def enc_cbz(src: int, dst: int, rt: int, is64: bool = True) -> int:
    rel = dst - src
    assert (rel & 3) == 0 and -(1 << 20) <= rel < (1 << 20)
    base = 0xB4000000 if is64 else 0x34000000
    return base | (((rel >> 2) & 0x7FFFF) << 5) | (rt & 31)


def enc_adrp(pc: int, target_page: int, rd: int) -> int:
    assert (target_page & 0xFFF) == 0
    delta_pages = (target_page - (pc & ~0xFFF)) >> 12
    assert -(1 << 20) <= delta_pages < (1 << 20)
    immlo = delta_pages & 3
    immhi = (delta_pages >> 2) & 0x7FFFF
    return 0x90000000 | (immlo << 29) | (immhi << 5) | (rd & 31)


def enc_movz_w(rd: int, imm16: int) -> int:
    assert 0 <= imm16 <= 0xFFFF
    return 0x52800000 | (imm16 << 5) | (rd & 31)


def enc_mov_w_wzr(rd: int) -> int:
    # mov wD, wzr  (orr wD, wzr, wzr)
    return 0x2A1F03E0 | (rd & 31)


def enc_add_x_imm(rd: int, rn: int, imm12: int) -> int:
    assert 0 <= imm12 <= 0xFFF
    return 0x91000000 | (imm12 << 10) | ((rn & 31) << 5) | (rd & 31)


def enc_ldr_x_imm(rt: int, rn: int, off: int) -> int:
    assert (off & 7) == 0 and 0 <= (off >> 3) <= 0xFFF
    return 0xF9400000 | ((off >> 3) << 10) | ((rn & 31) << 5) | (rt & 31)


def enc_ldr_w_imm(rt: int, rn: int, off: int) -> int:
    assert (off & 3) == 0 and 0 <= (off >> 2) <= 0xFFF
    return 0xB9400000 | ((off >> 2) << 10) | ((rn & 31) << 5) | (rt & 31)


def enc_str_w_imm(rt: int, rn: int, off: int) -> int:
    assert (off & 3) == 0 and 0 <= (off >> 2) <= 0xFFF
    return 0xB9000000 | ((off >> 2) << 10) | ((rn & 31) << 5) | (rt & 31)


def enc_cmp_w_imm(rn: int, imm12: int) -> int:
    assert 0 <= imm12 <= 0xFFF
    return 0x7100001F | (imm12 << 10) | ((rn & 31) << 5)


def enc_cmp_w_reg(rn: int, rm: int) -> int:
    return 0x6B00001F | ((rm & 31) << 16) | ((rn & 31) << 5)


def enc_add_w_reg(rd: int, rn: int, rm: int, lsl: int = 0) -> int:
    assert 0 <= lsl <= 31
    return 0x0B000000 | ((rm & 31) << 16) | (lsl << 10) | ((rn & 31) << 5) | (rd & 31)


def enc_tst_w_reg(rn: int, rm: int) -> int:
    return 0x6A00001F | ((rm & 31) << 16) | ((rn & 31) << 5)


def enc_cset_w(rd: int, cond: int) -> int:
    # cset wD, cond -> csinc wD, wzr, wzr, invert(cond)
    inv = cond ^ 1
    return 0x1A9F07E0 | (inv << 12) | (rd & 31)


COND_EQ = 0x0
COND_NE = 0x1
COND_HS = 0x2
COND_LE = 0xD


def pack_insns(insns: list[int]) -> bytes:
    return b"".join(struct.pack("<I", i) for i in insns)


# ---- Patch Builder ----

class PatchSet:
    def __init__(self, orig_bin: bytes):
        self.orig = orig_bin
        self.patches: list[tuple[int, bytes, str]] = []

    def add(self, va: int, expected: bytes | None, replacement: bytes, desc: str):
        if expected is not None:
            actual = self.orig[va : va + len(expected)]
            if actual != expected:
                raise RuntimeError(
                    f"Mismatch for {desc} @ {va:#x}:\n"
                    f"  expected: {expected.hex()}\n"
                    f"  actual:   {actual.hex()}"
                )
        assert va + len(replacement) <= 0x429420, f"Patch {desc} exceeds .text end!"
        self.patches.append((va, replacement, desc))
        print(f"  [OK] {desc} @ {va:#x} ({len(replacement)}B)")

    def build_ips32(self) -> bytes:
        # Sort and merge adjacent records; IPS32 offsets = va + NSO_HEADER_SIZE (0x100)
        sorted_p = sorted(self.patches, key=lambda x: x[0])
        merged: list[tuple[int, bytearray]] = []
        for va, rep, _ in sorted_p:
            off = va + NSO_HEADER_SIZE
            if merged and merged[-1][0] + len(merged[-1][1]) == off:
                merged[-1][1].extend(rep)
            else:
                if merged and merged[-1][0] + len(merged[-1][1]) > off:
                    raise RuntimeError(f"Overlapping patches near VA {va:#x}")
                merged.append((off, bytearray(rep)))

        out = bytearray(b"IPS32")
        for off, payload in merged:
            assert len(payload) <= 0xFFFF
            out += struct.pack(">IH", off, len(payload))
            out += payload
        out += b"EEOF"
        return bytes(out)


def build_patches(orig_bin: bytes, bag_size: int = 72) -> PatchSet:
    ps = PatchSet(orig_bin)

    # ------------------------------------------------------------------
    # 1. No Night Mode (ALL dungeons, including night-only / story night)
    # ------------------------------------------------------------------
    print("\n[1] No Night Mode (ALL dungeons forced Always Day)...")
    # InitFloorDayNight (0x091360):
    #   0x0913c0: tbnz w0, #0, #0x9143c -> nop (skip story night check)
    ps.add(0x0913C0, struct.pack("<I", 0x370003E0), struct.pack("<I", NOP),
           "InitFloorDayNight: disable story/event night branch")
    #   0x0913e0: b.eq #0x9146c -> nop (skip forced night-only dungeon check)
    ps.add(0x0913E0, struct.pack("<I", 0x54000460), struct.pack("<I", NOP),
           "InitFloorDayNight: disable night-only dungeon branch")
    #   0x0913e4: ldrb w8, [x19, #0x2d4] -> b #0x91408 (always jump to Case 0: Always Day)
    ps.add(0x0913E4, struct.pack("<I", 0x394B5268), struct.pack("<I", enc_b(0x0913E4, 0x091408)),
           "InitFloorDayNight: force Case 0 (Always Day, is_night=0, hide Sun/Moon HUD)")
    #   0x091438: tbz w0, #0, #0x913c4 -> b #0x913c4 (suspended-save night-demo check never enters night; frees 0x09143c..0x09145c)
    ps.add(0x091438, struct.pack("<I", 0x3607FC60), struct.pack("<I", enc_b(0x091438, 0x0913C4)),
           "InitFloorDayNight: disable suspended-save night-demo branch")

    # UpdateDayNight (0x09A420):
    #   0x09a440: ldrb w13, [x0, #0x2d4] -> mov w13, wzr (Always Day; existing night saves tick back to Day and stay Day)
    ps.add(0x09A440, struct.pack("<I", 0x394B500D), struct.pack("<I", enc_mov_w_wzr(13)),
           "UpdateDayNight: force floor mode 0 (Always Day)")

    # ------------------------------------------------------------------
    # 2. 3x Gold (Gitan) Earn
    # ------------------------------------------------------------------
    print("\n[2] 3x Gold (Gitan) Earn...")
    # Cave C @ 0x08989c..0x0898d4 (dead branch inside IsMessageAdvance after step 4)
    # 2a. DungeonCharacter::AddGitan helper @ 0x08989c (20B)
    cave_dun_gitan = 0x08989C
    dun_gitan_code = pack_insns([
        enc_cmp_w_imm(21, 0),                       # cmp w21, #0
        enc_bcond(cave_dun_gitan + 4, cave_dun_gitan + 12, COND_LE),  # b.le +8
        enc_add_w_reg(21, 21, 21, lsl=1),           # add w21, w21, w21, lsl #1  (w21 *= 3)
        enc_add_w_reg(9, 10, 21),                   # add w9, w10, w21 (original insn)
        RET,
    ])
    ps.add(cave_dun_gitan, None, dun_gitan_code, "Cave: DungeonCharacter::AddGitan 3x helper")
    ps.add(0x0FAB98, struct.pack("<I", 0x0B150149), struct.pack("<I", enc_bl(0x0FAB98, cave_dun_gitan)),
           "DungeonCharacter::AddGitan: hook add w9, w10, w21 -> 3x helper")

    # 2b. SaveData::AddCarriedGitan helper @ 0x0898b0 (20B)
    cave_sd_gitan = 0x0898B0
    sd_gitan_code = pack_insns([
        enc_cmp_w_imm(1, 0),                        # cmp w1, #0
        enc_bcond(cave_sd_gitan + 4, cave_sd_gitan + 12, COND_LE),    # b.le +8
        enc_add_w_reg(1, 1, 1, lsl=1),              # add w1, w1, w1, lsl #1     (w1 *= 3)
        enc_add_w_reg(8, 9, 1),                     # add w8, w9, w1 (original insn)
        RET,
    ])
    ps.add(cave_sd_gitan, None, sd_gitan_code, "Cave: SaveData::AddCarriedGitan 3x helper")
    ps.add(0x148C68, struct.pack("<I", 0x0B010128), struct.pack("<I", enc_bl(0x148C68, cave_sd_gitan)),
           "SaveData::AddCarriedGitan: hook add w8, w9, w1 -> 3x helper")

    # ------------------------------------------------------------------
    # 3. 3x Backpack Size (72 slots / 9 pages)
    # ------------------------------------------------------------------
    print(f"\n[3] Expanded Backpack ({bag_size} slots)...")
    alloc_size = 0xE8 + bag_size * 8  # 0xE8 + 72*8 = 0x328
    # 3a. Expand all 3 `new ItemBag` heap allocations (0xE8 -> 0x328)
    for addr in (0x07C7F4, 0x07CEBC, 0x07CEDC):
        ps.add(addr, struct.pack("<I", 0x52801D00), struct.pack("<I", enc_movz_w(0, alloc_size)),
               f"new ItemBag @ {addr:#x}: alloc 0xE8 -> {alloc_size:#x}")

    # 3b. ItemBag::ItemBag (0x16A660): ptr_array = this + 0xE8, capacity = 72 (0x48)
    ps.add(0x16A67C, struct.pack("<I", 0x91008001), struct.pack("<I", enc_add_x_imm(1, 0, 0xE8)),
           "ItemBag::ItemBag: ptr_array this+0x20 -> this+0xE8")
    ps.add(0x16A680, struct.pack("<I", 0x321D07E2), struct.pack("<I", enc_movz_w(2, bag_size)),
           f"ItemBag::ItemBag: capacity 24 -> {bag_size}")

    # 3c. ItemBag::Deserialize (0x16D92C): auto-upgrade existing 24-slot saves to max_capacity (72)
    cave_bag_deser = 0x0914B4  # 24B inside dead InitFloorDayNight cases (0x09146c..0x0914d8)
    bag_deser_code = pack_insns([
        0xA9BF7BFD,                                 # stp x29, x30, [sp, #-0x10]!
        enc_bl(cave_bag_deser + 4, 0x187F70),       # bl ItemContainer::Deserialize
        enc_ldr_w_imm(8, 20, 0x10),                 # ldr w8, [x20, #0x10] (max_capacity)
        enc_str_w_imm(8, 20, 0x14),                 # str w8, [x20, #0x14] (current_capacity = max_capacity)
        0xA8C17BFD,                                 # ldp x29, x30, [sp], #0x10
        RET,
    ])
    ps.add(cave_bag_deser, None, bag_deser_code, "Cave: ItemBag::Deserialize auto-upgrade helper")
    ps.add(0x16D92C, struct.pack("<I", enc_bl(0x16D92C, 0x187F70)),
           struct.pack("<I", enc_bl(0x16D92C, cave_bag_deser)),
           "ItemBag::Deserialize: hook ItemContainer::Deserialize -> auto-upgrade helper")

    # 3d. ItemBag::Deserialize bracelet bounds-check (safe for both old 0x18 and new 0xFF sentinels)
    cave_bracelet = 0x0898C4  # 12B at end of Cave C
    bracelet_code = pack_insns([
        enc_ldr_w_imm(8, 20, 0x18),                 # ldr w8, [x20, #0x18] (item_count)
        enc_cmp_w_reg(1, 8),                        # cmp w1, w8 (unsigned: b.hs skips if w1 >= item_count)
        RET,
    ])
    ps.add(cave_bracelet, None, bracelet_code, "Cave: ItemBag bracelet index bounds-check helper")
    ps.add(0x16DA00, struct.pack("<II", 0x7100603F, 0x540001A0),
           pack_insns([enc_bl(0x16DA00, cave_bracelet), enc_bcond(0x16DA04, 0x16DA38, COND_HS)]),
           "ItemBag::Deserialize: bracelet 1 bounds check (w1 >= item_count)")
    ps.add(0x16DA3C, struct.pack("<II", 0x7100603F, 0x540001A0),
           pack_insns([enc_bl(0x16DA3C, cave_bracelet), enc_bcond(0x16DA40, 0x16DA74, COND_HS)]),
           "ItemBag::Deserialize: bracelet 2 bounds check (w1 >= item_count)")

    # 3e. ItemBag::Serialize (0x16DBC4, 0x16DC00): "no bracelet" sentinel 0x18 -> 0xFF
    ps.add(0x16DBC4, struct.pack("<I", 0x321D07F6), struct.pack("<I", enc_movz_w(22, 0xFF)),
           "ItemBag::Serialize: bracelet 1 sentinel 0x18 -> 0xFF")
    ps.add(0x16DC00, struct.pack("<I", 0x321D07F5), struct.pack("<I", enc_movz_w(21, 0xFF)),
           "ItemBag::Serialize: bracelet 2 sentinel 0x18 -> 0xFF")

    # ------------------------------------------------------------------
    # 4. Instant Conversation, Cutscene & Opening Movie Skip
    # ------------------------------------------------------------------
    print("\n[4] Instant Conversation, Cutscene & Opening Movie Skip...")
    # 4a. Opening Movie (0x0785C0, 0x078600): remove 500ms lock & 2-stage skip
    ps.add(0x0785C0, struct.pack("<I", 0x54FFFC8B), struct.pack("<I", NOP),
           "Opening Movie: remove 500ms skip lock")
    ps.add(0x078600, struct.pack("<I", 0x370000A8), struct.pack("<I", enc_b(0x078600, 0x078614)),
           "Opening Movie: single button press immediately exits opening")

    # 4b. IsMessageAdvance (0x089840): always enable hold-to-fast-forward for L / R / X / B (0x0702)
    ps.add(0x089898, struct.pack("<I", 0x350003CB), struct.pack("<I", enc_b(0x089898, 0x089910)),
           "IsMessageAdvance: always enable hold-to-fast-forward (path 1)")
    ps.add(0x08990C, struct.pack("<I", 0x34FFFC8B), struct.pack("<I", NOP),
           "IsMessageAdvance: always enable hold-to-fast-forward (path 2)")
    cave_msg_skip = 0x09143C  # 20B inside dead night-demo branch (0x09143c..0x09145c)
    msg_skip_code = pack_insns([
        enc_ldr_w_imm(8, 8, 0x110),                 # ldr w8, [x8, #0x110] (Pad->held)
        enc_movz_w(9, 0x0702),                      # mov w9, #0x702 (X | L | R | B)
        enc_tst_w_reg(8, 9),                        # tst w8, w9
        enc_cset_w(20, COND_NE),                    # cset w20, ne
        RET,
    ])
    ps.add(cave_msg_skip, None, msg_skip_code, "Cave: IsMessageAdvance L/R/X/B hold helper")
    ps.add(0x089970, struct.pack("<II", 0x39444108, 0x53010514),
           pack_insns([enc_bl(0x089970, cave_msg_skip), NOP]),
           "IsMessageAdvance: hook held-button check -> L/R/X/B fast-forward")

    # 4c. WaitFrames (0x086890): holding L / R / X (0x0700) outside dungeons clamps wait to 1 frame
    cave_wf = 0x09146C  # 72B inside dead InitFloorDayNight cases (0x09146c..0x0914b4)
    wf_code = pack_insns([
        enc_cmp_w_imm(0, 1),                        # +00: cmp w0, #1
        enc_bcond(cave_wf + 0x04, cave_wf + 0x44, COND_LE),   # +04: b.le ret
        enc_adrp(cave_wf + 0x08, 0x7ED000, 8),      # +08: adrp x8, #0x7ed000 (GOT)
        enc_ldr_x_imm(9, 8, 0x6C0),                 # +0c: ldr x9, [x8, #0x6c0] (&g_SceneManager)
        enc_ldr_x_imm(9, 9, 0),                     # +10: ldr x9, [x9] (g_SceneManager)
        enc_cbz(cave_wf + 0x14, cave_wf + 0x24, 9), # +14: cbz x9, check_pad (NULL = boot/logo)
        enc_ldr_w_imm(9, 9, 0x7C),                  # +18: ldr w9, [x9, #0x7c] (scene_id)
        enc_cmp_w_imm(9, 1),                        # +1c: cmp w9, #1 (dungeon?)
        enc_bcond(cave_wf + 0x20, cave_wf + 0x40, COND_EQ),   # +20: b.eq restore_cmp
        enc_ldr_x_imm(9, 8, 0x5B0),                 # +24: ldr x9, [x8, #0x5b0] (&g_PadManager)
        enc_ldr_x_imm(9, 9, 0),                     # +28: ldr x9, [x9] (g_PadManager)
        enc_cbz(cave_wf + 0x2C, cave_wf + 0x40, 9), # +2c: cbz x9, restore_cmp
        enc_ldr_w_imm(9, 9, 0x118),                 # +30: ldr w9, [x9, #0x118] (PadManager->pad.held)
        0x7218093F,                                 # +34: tst w9, #0x700 (X | L | R)
        enc_bcond(cave_wf + 0x38, cave_wf + 0x40, COND_EQ),   # +38: b.eq restore_cmp
        enc_movz_w(0, 1),                           # +3c: mov w0, #1
        enc_cmp_w_imm(0, 1),                        # +40: restore_cmp: cmp w0, #1
        RET,                                        # +44: ret
    ])
    assert len(wf_code) == 72
    ps.add(cave_wf, None, wf_code, "Cave: WaitFrames L/R/X non-dungeon skip helper")
    ps.add(0x08689C, struct.pack("<I", 0x7100041F), struct.pack("<I", enc_bl(0x08689C, cave_wf)),
           "WaitFrames: hook cmp w0, #1 -> L/R/X cutscene skip helper")

    return ps


def apply_ips32(orig_bin: bytes, ips: bytes) -> bytearray:
    assert ips[:5] == b"IPS32", "Invalid IPS32 magic"
    assert ips[-4:] == b"EEOF", "Invalid IPS32 trailer"
    patched = bytearray(orig_bin)
    pos = 5
    rec_count = 0
    while pos < len(ips) - 4:
        off, sz = struct.unpack_from(">IH", ips, pos)
        pos += 6
        va = off - NSO_HEADER_SIZE
        assert 0 <= va and va + sz <= 0x429420, f"IPS32 record out of .text bounds: {va:#x}+{sz:#x}"
        if sz == 0:
            # RLE
            rle_sz, val = struct.unpack_from(">HB", ips, pos)
            pos += 3
            patched[va : va + rle_sz] = bytes([val]) * rle_sz
        else:
            patched[va : va + sz] = ips[pos : pos + sz]
            pos += sz
        rec_count += 1
    assert pos == len(ips) - 4, "Trailing bytes in IPS32"
    print(f"\n[VERIFY] Applied IPS32 ({len(ips)} bytes, {rec_count} records) cleanly to .text.")
    return patched


def verify_disasm(patched: bytes):
    try:
        from capstone import Cs, CS_ARCH_ARM64, CS_MODE_ARM
    except ImportError:
        print("[WARN] capstone not installed; skipping disassembly verification.")
        return

    md = Cs(CS_ARCH_ARM64, CS_MODE_ARM)
    regions = [
        ("No Night: InitFloorDayNight", 0x0913BC, 0x0913EC),
        ("No Night: InitFloorDayNight suspended", 0x091434, 0x091440),
        ("No Night: UpdateDayNight", 0x09A43C, 0x09A44C),
        ("3x Gold: DungeonAddGitan hook", 0x0FAB90, 0x0FABA0),
        ("3x Gold: SaveDataAddGitan hook", 0x148C60, 0x148C70),
        ("72-Slot Bag: new ItemBag #1", 0x07C7F0, 0x07C7FC),
        ("72-Slot Bag: new ItemBag #2/#3", 0x07CEB8, 0x07CEE4),
        ("72-Slot Bag: ItemBag::ItemBag", 0x16A678, 0x16A688),
        ("72-Slot Bag: ItemBag::Deserialize", 0x16D924, 0x16D934),
        ("72-Slot Bag: Bracelet checks", 0x16D9FC, 0x16DA0C),
        ("72-Slot Bag: Bracelet 2 check", 0x16DA38, 0x16DA48),
        ("72-Slot Bag: Serialize sentinels", 0x16DBC0, 0x16DC08),
        ("Skip: Opening Movie", 0x0785BC, 0x078608),
        ("Skip: IsMessageAdvance hooks", 0x089894, 0x0898D4),
        ("Skip: IsMessageAdvance path 2", 0x089908, 0x089914),
        ("Skip: IsMessageAdvance held", 0x08996C, 0x08997C),
        ("Skip: WaitFrames hook", 0x086898, 0x0868A8),
        ("Cave: msg_skip_helper", 0x09143C, 0x091450),
        ("Cave: waitframes_skip_helper", 0x09146C, 0x0914B4),
        ("Cave: itembag_deser_helper", 0x0914B4, 0x0914CC),
    ]
    print("\n[VERIFY] Capstone ARM64 disassembly of all patched sites:")
    for title, start, end in regions:
        print(f"  -- {title} ({start:#x}..{end:#x}) --")
        for ins in md.disasm(patched[start:end], start):
            print(f"    0x{ins.address:06x}: {ins.mnemonic:8s} {ins.op_str}")


def main():
    parser = argparse.ArgumentParser(description="Build Shiren 5 Plus (Switch) QoL IPS32 patch")
    parser.add_argument("main_bin", help="Path to uncompressed Switch `main` NSO binary")
    parser.add_argument("output_dir", help="Output release directory")
    parser.add_argument("--version", default="1.0", help="Mod version string")
    parser.add_argument("--bag-size", type=int, default=72, help="Backpack slots (default: 72)")
    args = parser.parse_args()

    with open(args.main_bin, "rb") as f:
        orig_bin = f.read()

    if len(orig_bin) < 0x429420:
        raise RuntimeError(f"Unexpected main_bin size {len(orig_bin):#x} (expected >= 0x429420)")

    print(f"Input NSO binary: {args.main_bin} ({len(orig_bin)} bytes)")
    print(f"Target Build ID:  {BUILD_ID}")

    ps = build_patches(orig_bin, bag_size=args.bag_size)
    ips_bytes = ps.build_ips32()

    # Write both Emulator-ready (Eden/Yuzu/Ryujinx) and Atmosphere CFW layouts
    emu_path = os.path.join(
        args.output_dir,
        f"shiren5_qol_v{args.version}",
        "exefs",
        f"{BUILD_ID}.ips",
    )
    ams_path = os.path.join(
        args.output_dir,
        "atmosphere",
        "exefs_patches",
        "shiren5_qol",
        f"{BUILD_ID}.ips",
    )
    for p in (emu_path, ams_path):
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, "wb") as f:
            f.write(ips_bytes)
        print(f"Wrote: {p} ({len(ips_bytes)} bytes)")

    patched = apply_ips32(orig_bin, ips_bytes)
    verify_disasm(patched)


if __name__ == "__main__":
    main()
