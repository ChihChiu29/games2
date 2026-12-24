#!/usr/bin/env python3
"""
patch_crazy_taxi.py — Crazy Taxi: Fare Wars (PSP, USA v2.01) Randomizer Mod Patcher

Patches PSP_GAME/USRDIR/DATA/CT1.PRX (Crazy Taxi 1, both Arcade and Original maps):
  1. True Randomized Customers & Destinations (every run, hardware-seeded):
     - Hooks InitCustomers -> InitDestinations (0x3593c -> 0xa8d58).
     - Seeds PRNG (seg1+0x71dfc) with sceKernelGetSystemTimeLow() (0xdce84).
     - Shuffles customer models (Fisher-Yates) and assigns random valid destinations
       with recalculated Manhattan road distances (filtering out too-close <3000 fares).
  2. Randomized Starting Point (every run):
     - Hooks StartGameRun -> InitPlayerCar (0x1a0d0 -> 0xa9000).
     - Arcade: picks a random road spawn from Sega's curated 137-point table (0x146d6c)
       and computes exact road-facing yaw via game helper 0x6c350.
     - Original: picks a random road waypoint from seg1+0x826f0 and computes yaw to next waypoint.
  3. Generous Real-Taxi Time Rewards:
     - +25s initial run time across all 6 difficulty tiers (0xe65b0).
     - +3.0s base pickup time (+180 frames across all tiers, 0xecee8).
     - +36% distance-to-time multiplier (0.11f -> 0.15f at 0x3285c).
     - Dropoff bonuses: Normal +2s -> +4s (0x32bb0), Speedy +5s -> +8s (0x32be0).
     - Softened late-run time decay curve (0xeceb8).
  4. Easy Taxi Bike Unlock (0x4fe98):
     - Hold L + press Cross on Character Select to pick Taxi Bike immediately.

All code caves fit cleanly inside the verified-dead function 0xa8d58..0xa9354 (1532 bytes)
and repurpose its existing 110 .rel.text relocation slots in-place (zero section shifts).
"""

import struct
import sys
from pathlib import Path
from capstone import Cs, CS_ARCH_MIPS, CS_MODE_MIPS32, CS_MODE_LITTLE_ENDIAN

TEXT_FILE_OFFSET = 0x74  # PT_LOAD 0 file offset (VA 0x0 -> file 0x74)
# Unreachable Dreamcast VMU screen functions ("No VM found" / "Press A to create a new file"):
CAVE1_START = 0x03d928
CAVE1_END   = 0x03db80  # 600 bytes, 33 .rel.text slots (RandomizeCustomersHook: 568 B, 27 relocs)
CAVE2_START = 0x03e80c
CAVE2_END   = 0x03eb24  # 792 bytes, 37 .rel.text slots (RandomizeStartPosHook: 464 B, 19 relocs)

R_MIPS_NONE = 0
R_MIPS_26 = 4
R_MIPS_HI16 = 5
R_MIPS_LO16 = 6


# --- Minimal, exact MIPS-II / FPU encoder (zero assembler quirks!) ---
REG = {
    "$zero": 0, "$at": 1, "$v0": 2, "$v1": 3,
    "$a0": 4, "$a1": 5, "$a2": 6, "$a3": 7,
    "$t0": 8, "$t1": 9, "$t2": 10, "$t3": 11,
    "$t4": 12, "$t5": 13, "$t6": 14, "$t7": 15,
    "$s0": 16, "$s1": 17, "$s2": 18, "$s3": 19,
    "$s4": 20, "$s5": 21, "$s6": 22, "$s7": 23,
    "$t8": 24, "$t9": 25, "$k0": 26, "$k1": 27,
    "$gp": 28, "$sp": 29, "$fp": 30, "$ra": 31,
}
FREG = {f"$f{i}": i for i in range(32)}


class MipsAsm:
    def __init__(self, base_va: int):
        self.base_va = base_va
        self.words = []
        self.labels = {}
        self.fixups = []  # (idx, kind, target_label)
        self.relocs = []  # (va, rtype, addr_base)

    @property
    def pc(self) -> int:
        return self.base_va + len(self.words) * 4

    def label(self, name: str):
        assert name not in self.labels, f"Duplicate label {name}"
        self.labels[name] = self.pc

    def emit(self, word: int):
        self.words.append(word & 0xffffffff)

    def rtype(self, op, rs, rt, rd, shamt, funct):
        self.emit((op << 26) | (rs << 21) | (rt << 16) | (rd << 11) | (shamt << 6) | funct)

    def itype(self, op, rs, rt, imm):
        self.emit((op << 26) | (rs << 21) | (rt << 16) | (imm & 0xffff))

    def jtype(self, op, target_va):
        self.emit((op << 26) | ((target_va >> 2) & 0x03ffffff))

    # Standard instructions
    def nop(self): self.emit(0)
    def addiu(self, rt, rs, imm): self.itype(0x09, REG[rs], REG[rt], imm)
    def ori(self, rt, rs, imm): self.itype(0x0d, REG[rs], REG[rt], imm)
    def andi(self, rt, rs, imm): self.itype(0x0c, REG[rs], REG[rt], imm)
    def slti(self, rt, rs, imm): self.itype(0x0a, REG[rs], REG[rt], imm)
    def sltiu(self, rt, rs, imm): self.itype(0x0b, REG[rs], REG[rt], imm)
    def lui(self, rt, imm): self.itype(0x0f, 0, REG[rt], imm)
    def lw(self, rt, imm, rs): self.itype(0x23, REG[rs], REG[rt], imm)
    def sw(self, rt, imm, rs): self.itype(0x2b, REG[rs], REG[rt], imm)
    def lhu(self, rt, imm, rs): self.itype(0x25, REG[rs], REG[rt], imm)
    def sh(self, rt, imm, rs): self.itype(0x29, REG[rs], REG[rt], imm)
    def lb(self, rt, imm, rs): self.itype(0x20, REG[rs], REG[rt], imm)
    def lbu(self, rt, imm, rs): self.itype(0x24, REG[rs], REG[rt], imm)
    def sb(self, rt, imm, rs): self.itype(0x28, REG[rs], REG[rt], imm)
    def lwc1(self, ft, imm, rs): self.itype(0x31, REG[rs], FREG[ft], imm)
    def swc1(self, ft, imm, rs): self.itype(0x39, REG[rs], FREG[ft], imm)

    def addu(self, rd, rs, rt): self.rtype(0, REG[rs], REG[rt], REG[rd], 0, 0x21)
    def subu(self, rd, rs, rt): self.rtype(0, REG[rs], REG[rt], REG[rd], 0, 0x23)
    def xor(self, rd, rs, rt): self.rtype(0, REG[rs], REG[rt], REG[rd], 0, 0x26)
    def slt(self, rd, rs, rt): self.rtype(0, REG[rs], REG[rt], REG[rd], 0, 0x2a)
    def sll(self, rd, rt, sa): self.rtype(0, 0, REG[rt], REG[rd], sa, 0x00)
    def srl(self, rd, rt, sa): self.rtype(0, 0, REG[rt], REG[rd], sa, 0x02)
    def sra(self, rd, rt, sa): self.rtype(0, 0, REG[rt], REG[rd], sa, 0x03)
    def move(self, rd, rs): self.addu(rd, rs, "$zero")
    def divu(self, rs, rt): self.rtype(0, REG[rs], REG[rt], 0, 0, 0x1b)
    def mfhi(self, rd): self.rtype(0, 0, 0, REG[rd], 0, 0x10)
    def mflo(self, rd): self.rtype(0, 0, 0, REG[rd], 0, 0x12)
    def jr(self, rs): self.rtype(0, REG[rs], 0, 0, 0, 0x08)

    # FPU instructions (single precision)
    def mfc1(self, rt, fs): self.emit((0x11 << 26) | (0x00 << 21) | (REG[rt] << 16) | (FREG[fs] << 11))
    def mtc1(self, rt, fs): self.emit((0x11 << 26) | (0x04 << 21) | (REG[rt] << 16) | (FREG[fs] << 11))
    def add_s(self, fd, fs, ft): self.emit((0x11 << 26) | (0x10 << 21) | (FREG[ft] << 16) | (FREG[fs] << 11) | (FREG[fd] << 6) | 0x00)
    def sub_s(self, fd, fs, ft): self.emit((0x11 << 26) | (0x10 << 21) | (FREG[ft] << 16) | (FREG[fs] << 11) | (FREG[fd] << 6) | 0x01)
    def c_lt_s(self, fs, ft): self.emit((0x11 << 26) | (0x10 << 21) | (FREG[ft] << 16) | (FREG[fs] << 11) | 0x3c)

    # Relocated address helpers
    @staticmethod
    def split_hi_lo(addr: int):
        lo = addr & 0xffff
        hi = (addr >> 16) & 0xffff
        if lo >= 0x8000:
            hi = (hi + 1) & 0xffff
            lo -= 0x10000
        return hi, lo

    def rel_lui(self, rt: str, addr: int, seg: int):
        hi, _ = self.split_hi_lo(addr)
        self.relocs.append((self.pc, R_MIPS_HI16, seg))
        self.lui(rt, hi)

    def rel_addiu(self, rt: str, rs: str, addr: int, seg: int):
        _, lo = self.split_hi_lo(addr)
        self.relocs.append((self.pc, R_MIPS_LO16, seg))
        self.addiu(rt, rs, lo)

    def rel_lw(self, rt: str, rs: str, addr: int, seg: int):
        _, lo = self.split_hi_lo(addr)
        self.relocs.append((self.pc, R_MIPS_LO16, seg))
        self.lw(rt, lo, rs)

    def rel_sw(self, rt: str, rs: str, addr: int, seg: int):
        _, lo = self.split_hi_lo(addr)
        self.relocs.append((self.pc, R_MIPS_LO16, seg))
        self.sw(rt, lo, rs)

    def rel_jal(self, target_va: int):
        self.relocs.append((self.pc, R_MIPS_26, 0))
        self.jtype(0x03, target_va)

    def la_rel(self, reg: str, addr: int, seg: int):
        self.rel_lui(reg, addr, seg)
        self.rel_addiu(reg, reg, addr, seg)

    # Branches (resolved at finalize)
    def _branch(self, op, rs, rt, label):
        self.fixups.append((len(self.words), op, rs, rt, label))
        self.emit(0)

    def beq(self, rs, rt, label): self._branch(0x04, REG[rs], REG[rt], label)
    def bne(self, rs, rt, label): self._branch(0x05, REG[rs], REG[rt], label)
    def b(self, label): self.beq("$zero", "$zero", label)
    def beqz(self, rs, label): self.beq(rs, "$zero", label)
    def bnez(self, rs, label): self.bne(rs, "$zero", label)
    def bc1t(self, label): self._branch(0x11, 0x08, 0x01, label)
    def bc1f(self, label): self._branch(0x11, 0x08, 0x00, label)

    def finalize(self) -> bytes:
        for idx, op, rs, rt, label in self.fixups:
            assert label in self.labels, f"Unknown label {label}"
            pc = self.base_va + idx * 4
            delta = (self.labels[label] - (pc + 4)) >> 2
            assert -32768 <= delta <= 32767, f"Branch out of range to {label}: {delta}"
            self.words[idx] = (op << 26) | (rs << 21) | (rt << 16) | (delta & 0xffff)
        return struct.pack(f"<{len(self.words)}I", *self.words)


def build_randomize_customers(base_va: int) -> tuple[bytes, list]:
    """
    RandomizeCustomersHook() — hooked at 0x3593c (replaces jal 0x351e4 in InitCustomers).
    1. Calls original InitDestinations() (0x351e4).
    2. If course_id >= 2 or is_2p != 0: returns immediately.
    3. Seeds PRNG (seg1+0x71dfc) using sceKernelGetSystemTimeLow() (0xdce84).
    4. For active customer table (Arcade/Original x Normal/AnotherDay):
       - Shuffles model_id (+0x04) via Fisher-Yates across entries.
       - For each slot s in 0..2:
         - Picks random dest_id in 0..dest_cnt-1 (retrying up to 6 times if
           Manhattan distance |cust.x - dest.x| + |cust.z - dest.z| < 3000.0f).
         - Writes dest_id to entry+0x18+s and Manhattan distance to entry+0x1c+s*4.
    """
    a = MipsAsm(base_va)

    # Prologue: save $ra, $s0..$s7, $fp, $f20 (64 bytes)
    a.addiu("$sp", "$sp", -0x40)
    a.sw("$ra", 0x38, "$sp")
    a.sw("$fp", 0x34, "$sp")
    a.sw("$s7", 0x30, "$sp")
    a.sw("$s6", 0x2c, "$sp")
    a.sw("$s5", 0x28, "$sp")
    a.sw("$s4", 0x24, "$sp")
    a.sw("$s3", 0x20, "$sp")
    a.sw("$s2", 0x1c, "$sp")
    a.sw("$s1", 0x18, "$sp")
    a.sw("$s0", 0x14, "$sp")
    a.swc1("$f20", 0x10, "$sp")

    # 1. Call original InitDestinations()
    a.rel_jal(0x351e4)
    a.nop()

    # 2. Check course_id < 2 and is_2p == 0
    a.rel_lui("$t0", 0x72bec, 1)
    a.rel_lw("$s0", "$t0", 0x72bec, 1)    # $s0 = course_id (0=Arcade, 1=Original, 2=Box)
    a.sltiu("$t1", "$s0", 2)
    a.beqz("$t1", "done")
    a.nop()

    a.rel_lui("$t0", 0x3dcd8, 1)
    a.rel_lw("$t1", "$t0", 0x3dcd8, 1)    # $t1 = is_2p
    a.bnez("$t1", "done")
    a.nop()

    # 3. Seed PRNG with sceKernelGetSystemTimeLow() ^ current seed
    a.rel_jal(0xdce84)
    a.nop()
    a.la_rel("$t0", 0x71dfc, 1)
    a.lw("$t1", 0x00, "$t0")
    a.xor("$t1", "$t1", "$v0")
    a.sw("$t1", 0x00, "$t0")
    # Warm up LCG twice
    a.rel_jal(0x3dbc)
    a.nop()
    a.rel_jal(0x3dbc)
    a.nop()

    # 4. Determine active customer table ($s1), count ($s2), dest_cnt ($s3)
    a.rel_lui("$t0", 0x41dc8, 1)
    a.rel_lw("$t1", "$t0", 0x41dc8, 1)    # $t1 = is_another_day
    a.bnez("$s0", "orig_map")
    a.nop()

    # Arcade map (course_id == 0)
    a.ori("$s3", "$zero", 33)             # 33 destinations (0..32)
    a.bnez("$t1", "arc_another")
    a.nop()
    a.la_rel("$s1", 0x13d3c0, 0)          # Arcade Normal table
    a.ori("$s2", "$zero", 246)
    a.b("got_table")
    a.nop()

    a.label("arc_another")
    a.la_rel("$s1", 0x13fa30, 0)          # Arcade Another Day table
    a.ori("$s2", "$zero", 202)
    a.b("got_table")
    a.nop()

    # Original map (course_id == 1)
    a.label("orig_map")
    a.ori("$s3", "$zero", 29)             # 29 destinations (0..28)
    a.ori("$s2", "$zero", 246)
    a.bnez("$t1", "orig_another")
    a.nop()
    a.la_rel("$s1", 0x1419c0, 0)          # Original Normal table
    a.b("got_table")
    a.nop()

    a.label("orig_another")
    a.la_rel("$s1", 0x144030, 0)          # Original Another Day table

    a.label("got_table")
    # $s4 = destination table base (seg1 + 0x82728 = entry 0)
    a.la_rel("$s4", 0x82728, 1)
    # $f20 (callee-saved) = min distance threshold 3000.0f (0x453b8000)
    a.lui("$t0", 0x453b)
    a.ori("$t0", "$t0", 0x8000)
    a.mtc1("$t0", "$f20")

    # Outer loop: $s5 = i (0 .. $s2 - 1), $s6 = &table[i]
    a.ori("$s5", "$zero", 0)
    a.move("$s6", "$s1")

    a.label("cust_loop")
    a.slt("$t0", "$s5", "$s2")
    a.beqz("$t0", "done")
    a.nop()

    # Fisher-Yates shuffle of model_id (+0x04) with random entry j in 0..$s2-1
    a.rel_jal(0x3dbc)
    a.nop()
    a.divu("$v0", "$s2")
    a.mfhi("$t0")
    # t1 = j * 40 = (j << 5) + (j << 3)
    a.sll("$t1", "$t0", 5)
    a.sll("$t2", "$t0", 3)
    a.addu("$t1", "$t1", "$t2")
    a.addu("$t1", "$t1", "$s1")
    a.lw("$t2", 0x04, "$s6")
    a.lw("$t3", 0x04, "$t1")
    a.sw("$t3", 0x04, "$s6")
    a.sw("$t2", 0x04, "$t1")

    # Inner loop: $s7 = slot s (0, 1, 2)
    a.ori("$s7", "$zero", 0)
    a.label("slot_loop")
    a.sltiu("$t0", "$s7", 3)
    a.beqz("$t0", "next_cust")
    a.nop()

    # Retry loop: $fp = retries (0..5)
    a.ori("$fp", "$zero", 0)
    a.label("retry_dest")
    a.rel_jal(0x3dbc)
    a.nop()
    a.divu("$v0", "$s3")
    a.mfhi("$t4")                         # $t4 = candidate dest_id (0..dest_cnt-1)

    # dest_ptr = $s4 + dest_id * 24 = $s4 + (dest_id << 4) + (dest_id << 3)
    a.sll("$t0", "$t4", 4)
    a.sll("$t1", "$t4", 3)
    a.addu("$t0", "$t0", "$t1")
    a.addu("$t0", "$t0", "$s4")

    # Compute Manhattan distance = |cust.x - dest.x| + |cust.z - dest.z|
    a.lwc1("$f12", 0x08, "$s6")           # cust.x
    a.lwc1("$f13", 0x04, "$t0")           # dest.x
    a.sub_s("$f12", "$f12", "$f13")
    a.mfc1("$t1", "$f12")
    a.sll("$t1", "$t1", 1)
    a.srl("$t1", "$t1", 1)                # fabsf(dx)
    a.mtc1("$t1", "$f12")

    a.lwc1("$f14", 0x10, "$s6")           # cust.z
    a.lwc1("$f15", 0x0c, "$t0")           # dest.z
    a.sub_s("$f14", "$f14", "$f15")
    a.mfc1("$t1", "$f14")
    a.sll("$t1", "$t1", 1)
    a.srl("$t1", "$t1", 1)                # fabsf(dz)
    a.mtc1("$t1", "$f14")

    a.add_s("$f12", "$f12", "$f14")       # $f12 = manhattan road distance

    # If dist < 3000.0f and retries < 5, retry!
    a.c_lt_s("$f12", "$f20")
    a.nop()
    a.bc1f("accept_dest")
    a.nop()
    a.sltiu("$t1", "$fp", 5)
    a.bnez("$t1", "retry_dest")
    a.addiu("$fp", "$fp", 1)

    a.label("accept_dest")
    # Store dest_id to entry + 0x18 + s
    a.addu("$t0", "$s6", "$s7")
    a.sb("$t4", 0x18, "$t0")
    # Store road_dist to entry + 0x1c + s*4
    a.sll("$t1", "$s7", 2)
    a.addu("$t1", "$s6", "$t1")
    a.swc1("$f12", 0x1c, "$t1")

    a.addiu("$s7", "$s7", 1)
    a.b("slot_loop")
    a.nop()

    a.label("next_cust")
    a.addiu("$s5", "$s5", 1)
    a.b("cust_loop")
    a.addiu("$s6", "$s6", 0x28)

    # Epilogue
    a.label("done")
    a.lwc1("$f20", 0x10, "$sp")
    a.lw("$s0", 0x14, "$sp")
    a.lw("$s1", 0x18, "$sp")
    a.lw("$s2", 0x1c, "$sp")
    a.lw("$s3", 0x20, "$sp")
    a.lw("$s4", 0x24, "$sp")
    a.lw("$s5", 0x28, "$sp")
    a.lw("$s6", 0x2c, "$sp")
    a.lw("$s7", 0x30, "$sp")
    a.lw("$fp", 0x34, "$sp")
    a.lw("$ra", 0x38, "$sp")
    a.jr("$ra")
    a.addiu("$sp", "$sp", 0x40)

    return a.finalize(), a.relocs


def build_randomize_start_pos(base_va: int) -> tuple[bytes, list]:
    """
    RandomizeStartPosHook($a0) — hooked at 0x1a0d0 (replaces jal 0x18dfc in StartGameRun).
    1. Calls original InitPlayerCar($a0) (0x18dfc).
    2. If course_id >= 2 or is_2p != 0: returns immediately.
    3. Seeds PRNG with sceKernelGetSystemTimeLow() (0xdce84).
    4. Arcade (course_id == 0):
       - Picks r = rand() % 137 from curated spawn table at seg0+0x146d6c.
       - Sets car pos (0x78..0x80) and prev pos (0x8c..0x94) to (x, y+2.0f, z).
       - Computes exact road-facing yaw via game helper 0x6c350 using cust[wid].
    5. Original (course_id == 1):
       - Picks r = 2 + (rand() % (num_wp - 4)) from road waypoints *(seg1+0x826f0).
       - Sets car pos & prev pos to (x, y+10.0f, z).
       - Computes road-facing yaw toward waypoints[r+1] via 0x6c350.
    6. Zeroes pitch/roll and syncs camera yaw (0x9a, 0xf4).
    """
    a = MipsAsm(base_va)

    a.addiu("$sp", "$sp", -0x20)
    a.sw("$ra", 0x18, "$sp")
    a.sw("$s2", 0x14, "$sp")
    a.sw("$s1", 0x10, "$sp")
    a.sw("$s0", 0x0c, "$sp")

    # 1. Call original InitPlayerCar($a0)
    a.rel_jal(0x18dfc)
    a.nop()

    # 2. Check course_id < 2 and is_2p == 0
    a.rel_lui("$t0", 0x72bec, 1)
    a.rel_lw("$s0", "$t0", 0x72bec, 1)    # $s0 = course_id
    a.sltiu("$t1", "$s0", 2)
    a.beqz("$t1", "done")
    a.nop()

    a.rel_lui("$t0", 0x3dcd8, 1)
    a.rel_lw("$t1", "$t0", 0x3dcd8, 1)    # $t1 = is_2p
    a.bnez("$t1", "done")
    a.nop()

    # 3. Seed PRNG
    a.rel_jal(0xdce84)
    a.nop()
    a.la_rel("$t0", 0x71dfc, 1)
    a.lw("$t1", 0x00, "$t0")
    a.xor("$t1", "$t1", "$v0")
    a.sw("$t1", 0x00, "$t0")
    a.rel_jal(0x3dbc)
    a.nop()

    # $s2 = player car struct (seg1 + 0x3ef40)
    a.la_rel("$s2", 0x3ef40, 1)

    a.bnez("$s0", "orig_start")
    a.nop()

    # --- Arcade random start (137 curated spawn points at seg0+0x146d6c) ---
    a.rel_jal(0x3dbc)
    a.nop()
    a.ori("$t0", "$zero", 137)
    a.divu("$v0", "$t0")
    a.mfhi("$t0")
    a.sll("$t0", "$t0", 4)                # r * 16
    a.la_rel("$s1", 0x146d6c, 0)
    a.addu("$s1", "$s1", "$t0")           # $s1 = &spawn[r]

    a.lwc1("$f12", 0x04, "$s1")           # x
    a.lwc1("$f13", 0x08, "$s1")           # y
    a.lwc1("$f14", 0x0c, "$s1")           # z
    a.lui("$t0", 0x4000)                  # 2.0f
    a.mtc1("$t0", "$f15")
    a.add_s("$f13", "$f13", "$f15")       # y + 2.0f

    # Store pos (0x78..0x80) and prev_pos (0x8c..0x94)
    a.swc1("$f12", 0x78, "$s2")
    a.swc1("$f13", 0x7c, "$s2")
    a.swc1("$f14", 0x80, "$s2")
    a.swc1("$f12", 0x8c, "$s2")
    a.swc1("$f13", 0x90, "$s2")
    a.swc1("$f14", 0x94, "$s2")

    # Compute yaw from cust[wid] (matching 0x19610..0x19640 exactly)
    a.lw("$t0", 0x00, "$s1")              # wid
    a.sll("$t1", "$t0", 5)
    a.sll("$t2", "$t0", 3)
    a.addu("$t0", "$t1", "$t2")           # wid * 40
    a.la_rel("$t1", 0x13d3c0, 0)
    a.addu("$t0", "$t0", "$t1")
    a.lwc1("$f15", 0x08, "$t0")           # cust.x
    a.lwc1("$f16", 0x10, "$t0")           # cust.z
    a.sub_s("$f12", "$f12", "$f15")       # dx = spawn.x - cust.x
    a.sub_s("$f13", "$f16", "$f14")       # dz = cust.z - spawn.z
    a.b("apply_yaw")
    a.nop()

    # --- Original random start (road waypoints *(seg1+0x826f0), count *(seg1+0x826f4)) ---
    a.label("orig_start")
    a.rel_lui("$t0", 0x826f0, 1)
    a.rel_lw("$s1", "$t0", 0x826f0, 1)    # waypoints ptr
    a.beqz("$s1", "done")
    a.nop()
    a.rel_lui("$t0", 0x826f4, 1)
    a.rel_lw("$t1", "$t0", 0x826f4, 1)    # num_wp
    a.sltiu("$t2", "$t1", 10)
    a.bnez("$t2", "done")
    a.nop()

    a.addiu("$t1", "$t1", -4)             # range = num_wp - 4
    a.sw("$t1", 0x04, "$sp")
    a.rel_jal(0x3dbc)
    a.nop()
    a.lw("$t1", 0x04, "$sp")
    a.divu("$v0", "$t1")
    a.mfhi("$t0")
    a.addiu("$t0", "$t0", 2)              # r = 2 + (rand() % (num_wp - 4))
    # offset = r * 12 = (r << 3) + (r << 2)
    a.sll("$t1", "$t0", 3)
    a.sll("$t2", "$t0", 2)
    a.addu("$t0", "$t1", "$t2")
    a.addu("$s1", "$s1", "$t0")           # $s1 = &wp[r]

    a.lwc1("$f12", 0x00, "$s1")           # x
    a.lwc1("$f13", 0x04, "$s1")           # y
    a.lwc1("$f14", 0x08, "$s1")           # z
    a.lui("$t0", 0x4120)                  # 10.0f
    a.mtc1("$t0", "$f15")
    a.add_s("$f13", "$f13", "$f15")       # y + 10.0f

    a.swc1("$f12", 0x78, "$s2")
    a.swc1("$f13", 0x7c, "$s2")
    a.swc1("$f14", 0x80, "$s2")
    a.swc1("$f12", 0x8c, "$s2")
    a.swc1("$f13", 0x90, "$s2")
    a.swc1("$f14", 0x94, "$s2")

    # Next waypoint wp[r+1] at $s1 + 12
    a.lwc1("$f15", 0x0c, "$s1")           # next.x
    a.lwc1("$f16", 0x14, "$s1")           # next.z
    a.sub_s("$f12", "$f12", "$f15")       # dx = wp.x - next.x
    a.sub_s("$f13", "$f16", "$f14")       # dz = next.z - wp.z

    a.label("apply_yaw")
    a.sh("$zero", 0x84, "$s2")            # pitch = 0
    a.sh("$zero", 0x88, "$s2")            # roll = 0
    a.sh("$zero", 0x98, "$s2")            # prev pitch = 0
    a.sh("$zero", 0x9c, "$s2")            # prev roll = 0
    a.addiu("$a0", "$s2", 0x86)           # &car->yaw
    a.rel_jal(0x6c350)
    a.nop()
    # Sync prev yaw (0x9a) and camera yaw (0xf4)
    a.lhu("$t0", 0x86, "$s2")
    a.sh("$t0", 0x9a, "$s2")
    a.sh("$t0", 0xf4, "$s2")

    a.label("done")
    a.lw("$s0", 0x0c, "$sp")
    a.lw("$s1", 0x10, "$sp")
    a.lw("$s2", 0x14, "$sp")
    a.lw("$ra", 0x18, "$sp")
    a.jr("$ra")
    a.addiu("$sp", "$sp", 0x20)

    return a.finalize(), a.relocs


def build_modern_controls(base_va: int, state_va: int) -> tuple[bytes, list]:
    """
    ModernControlsHook($a0) — hooked at 0x4d160 (replaces jal 0x4c9b0 for Player 1).
    1. Calls original pad mapper 0x4c9b0($a0).
    2. Remaps in-game driving inputs on seg1+0x72bf8 (menus read raw 0x00/0x04 untouched!):
       - Cross (0x4000) or R (0x0200): Drive forward (auto-shift D + full gas 255).
       - Circle (0x2000) (when Cross/R not held): Reverse (auto-shift R + full gas 255).
       - Square (0x8000) or L (0x0100): Brake (255).
       Tracks prev_dir in state_va+1 so overlapping Cross/Circle still emits a clean shift pulse.
    3. Applies a smooth 50%-per-frame steering filter on 0x18 (using prev_steer at state_va+0)
       to eliminate twitchy 1-frame snap steering.
    """
    a = MipsAsm(base_va)
    a.addiu("$sp", "$sp", -0x10)
    a.sw("$ra", 0x08, "$sp")
    a.sw("$s0", 0x04, "$sp")

    # 1. Call original 0x4c9b0($a0)
    a.rel_jal(0x4c9b0)
    a.nop()

    # $s0 = seg1 + 0x72bf8 (P1 pad struct)
    a.la_rel("$s0", 0x72bf8, 1)
    # $t7 = state_va (byte 0 = prev_steer, byte 1 = prev_dir)
    a.la_rel("$t7", state_va, 0)

    a.lw("$t0", 0x00, "$s0")              # held buttons
    a.lbu("$t6", 0x01, "$t7")             # prev_dir (0=none, 1=drive, 2=rev)

    # Clear driving outputs by default
    a.sb("$zero", 0x19, "$s0")            # gas = 0
    a.sb("$zero", 0x1a, "$s0")            # brake = 0
    a.sb("$zero", 0x1b, "$s0")            # drive_held = 0
    a.sb("$zero", 0x1c, "$s0")            # rev_held = 0
    a.sb("$zero", 0x1f, "$s0")            # drive_pressed = 0
    a.sb("$zero", 0x20, "$s0")            # rev_pressed = 0

    # Brake: Square (0x8000) or L (0x0100)
    a.andi("$t1", "$t0", 0x8100)
    a.beqz("$t1", "check_drive")
    a.nop()
    a.ori("$t2", "$zero", 0xff)
    a.sb("$t2", 0x1a, "$s0")

    # Drive forward: Cross (0x4000) or R (0x0200)
    a.label("check_drive")
    a.andi("$t1", "$t0", 0x4200)
    a.beqz("$t1", "check_rev")
    a.nop()
    a.ori("$t2", "$zero", 0xff)
    a.sb("$t2", 0x19, "$s0")              # gas = 255
    a.ori("$t3", "$zero", 1)
    a.sb("$t3", 0x1b, "$s0")              # drive_held = 1
    a.beq("$t6", "$t3", "save_dir")
    a.nop()
    a.sb("$t3", 0x1f, "$s0")              # drive_pressed = 1 (transition into D!)
    a.b("save_dir")
    a.nop()

    # Reverse: Circle (0x2000)
    a.label("check_rev")
    a.andi("$t1", "$t0", 0x2000)
    a.beqz("$t1", "no_gas")
    a.nop()
    a.ori("$t2", "$zero", 0xff)
    a.sb("$t2", 0x19, "$s0")              # gas = 255
    a.ori("$t2", "$zero", 1)
    a.sb("$t2", 0x1c, "$s0")              # rev_held = 1
    a.ori("$t3", "$zero", 2)
    a.beq("$t6", "$t3", "save_dir")
    a.nop()
    a.sb("$t2", 0x20, "$s0")              # rev_pressed = 1 (transition into R!)
    a.b("save_dir")
    a.nop()

    a.label("no_gas")
    a.ori("$t3", "$zero", 0)

    a.label("save_dir")
    a.sb("$t3", 0x01, "$t7")              # prev_dir = cur_dir

    # Smooth steering filter on 0x18($s0) (0..255, center 128)
    a.lbu("$t1", 0x18, "$s0")             # target steer
    a.lbu("$t2", 0x00, "$t7")             # prev steer
    a.subu("$t3", "$t1", "$t2")           # diff = target - prev (signed)
    # If |diff| <= 3: snap to target
    a.addiu("$t4", "$t3", 3)
    a.sltiu("$t4", "$t4", 7)
    a.bnez("$t4", "store_steer")
    a.move("$t5", "$t1")
    # Otherwise: cur = prev + (diff >> 1)
    a.sra("$t4", "$t3", 1)
    a.addu("$t5", "$t2", "$t4")

    a.label("store_steer")
    a.sb("$t5", 0x18, "$s0")
    a.sb("$t5", 0x00, "$t7")

    a.lw("$s0", 0x04, "$sp")
    a.lw("$ra", 0x08, "$sp")
    a.jr("$ra")
    a.addiu("$sp", "$sp", 0x10)
    return a.finalize(), a.relocs


def build_easy_taxi_bike(base_va: int) -> tuple[bytes, list]:
    """
    Replaces 0x4fe98..0x4ffd4 (original 6-step Taxi Bike secret code).
    New behavior: Hold L (0x100) + press Cross (0x4000) on Character Select
    -> immediately sets seg1+0xcd34 = 4 (Taxi Bike!).
    """
    a = MipsAsm(base_va)
    a.la_rel("$t0", 0x72bf8, 1)
    a.lw("$a1", 0x00, "$t0")              # held buttons
    a.andi("$a2", "$a1", 0x0100)          # L held?
    a.beqz("$a2", "ret_bike")
    a.nop()
    a.lw("$a1", 0x04, "$t0")              # newly pressed buttons
    a.andi("$a2", "$a1", 0x4000)          # Cross pressed?
    a.beqz("$a2", "ret_bike")
    a.nop()
    a.ori("$a0", "$zero", 4)
    a.rel_lui("$t2", 0xcd34, 1)
    a.rel_sw("$a0", "$t2", 0xcd34, 1)     # seg1+0xcd34 = 4 (Taxi Bike!)
    a.label("ret_bike")
    a.jr("$ra")
    a.nop()
    return a.finalize(), a.relocs


def find_rel_text_section(buf: bytearray):
    e_shoff = struct.unpack_from("<I", buf, 0x20)[0]
    e_shentsize, e_shnum, e_shstrndx = struct.unpack_from("<HHH", buf, 0x2e)
    shstr_off = struct.unpack_from("<I", buf, e_shoff + e_shstrndx * e_shentsize + 0x10)[0]
    for i in range(e_shnum):
        off = e_shoff + i * e_shentsize
        sh_name, sh_type, sh_flags, sh_addr, sh_offset, sh_size = struct.unpack_from("<IIIIII", buf, off)
        end = buf.index(b"\x00", shstr_off + sh_name)
        name = buf[shstr_off + sh_name : end].decode("ascii", "replace")
        if name == ".rel.text":
            return sh_offset, sh_size
    raise RuntimeError(".rel.text section not found")


def replace_relocs_in_ranges(buf: bytearray, dead_ranges: list[tuple[int, int]], new_relocs: list[tuple[int, int, int]]):
    """
    Repurpose existing .rel.text slots inside dead_ranges for new_relocs (in-place, zero shifts).
    Unused dead slots are set to R_MIPS_NONE (0).
    """
    rel_off, rel_sz = find_rel_text_section(buf)
    free_slots = []
    for p in range(0, rel_sz, 8):
        r_off, r_info = struct.unpack_from("<II", buf, rel_off + p)
        if any(lo <= r_off < hi for lo, hi in dead_ranges):
            free_slots.append(rel_off + p)

    assert len(new_relocs) <= len(free_slots), (
        f"Need {len(new_relocs)} reloc slots, only {len(free_slots)} available!"
    )
    print(f"  .rel.text slots: using {len(new_relocs)} / {len(free_slots)} repurposed slots")

    for i, slot_off in enumerate(free_slots):
        if i < len(new_relocs):
            va, rtype, addr_base = new_relocs[i]
            r_info = (addr_base << 16) | (0 << 8) | rtype
            struct.pack_into("<II", buf, slot_off, va, r_info)
        else:
            struct.pack_into("<II", buf, slot_off, 0, R_MIPS_NONE)


def verify_disasm(code: bytes, base_va: int, name: str):
    md = Cs(CS_ARCH_MIPS, CS_MODE_MIPS32 | CS_MODE_LITTLE_ENDIAN)
    insns = list(md.disasm(code, base_va))
    assert len(insns) == len(code) // 4, f"{name}: disassembly mismatch ({len(insns)} vs {len(code)//4})"
    print(f"  [OK] {name}: {len(code)} bytes ({len(insns)} MIPS insns) @ {base_va:#x}..{base_va+len(code):#x}")


def patch_ct1(in_path: Path, out_path: Path):
    buf = bytearray(in_path.read_bytes())

    # 1. Build code caves inside unreachable Dreamcast VMU functions
    cust_va = CAVE1_START
    cust_code, cust_relocs = build_randomize_customers(cust_va)
    verify_disasm(cust_code, cust_va, "RandomizeCustomersHook")
    assert cust_va + len(cust_code) <= CAVE1_END, "Cave 1 overflow!"

    start_va = CAVE2_START
    start_code, start_relocs = build_randomize_start_pos(start_va)
    verify_disasm(start_code, start_va, "RandomizeStartPosHook")

    ctrl_va = (start_va + len(start_code) + 15) & ~15
    state_va = CAVE2_END - 4  # 4 bytes at end of Cave 2: byte 0 = prev_steer (init 128), byte 1 = prev_dir (0)
    ctrl_code, ctrl_relocs = build_modern_controls(ctrl_va, state_va)
    verify_disasm(ctrl_code, ctrl_va, "ModernControlsHook")
    assert ctrl_va + len(ctrl_code) <= state_va, "Cave 2 overflow!"

    # 2. Build Easy Taxi Bike replacement at 0x4fe98..0x4ffd4
    bike_va = 0x4fe98
    bike_code, bike_relocs = build_easy_taxi_bike(bike_va)
    verify_disasm(bike_code, bike_va, "EasyTaxiBike")
    assert bike_va + len(bike_code) <= 0x4ffd4

    # Write code caves (NOP-fill remaining cave space)
    buf[TEXT_FILE_OFFSET + CAVE1_START : TEXT_FILE_OFFSET + CAVE1_END] = b"\x00" * (CAVE1_END - CAVE1_START)
    buf[TEXT_FILE_OFFSET + cust_va : TEXT_FILE_OFFSET + cust_va + len(cust_code)] = cust_code

    buf[TEXT_FILE_OFFSET + CAVE2_START : TEXT_FILE_OFFSET + CAVE2_END] = b"\x00" * (CAVE2_END - CAVE2_START)
    buf[TEXT_FILE_OFFSET + start_va : TEXT_FILE_OFFSET + start_va + len(start_code)] = start_code
    buf[TEXT_FILE_OFFSET + ctrl_va : TEXT_FILE_OFFSET + ctrl_va + len(ctrl_code)] = ctrl_code
    buf[TEXT_FILE_OFFSET + state_va] = 128  # prev_steer = centered (128)
    buf[TEXT_FILE_OFFSET + state_va + 1] = 0  # prev_dir = none

    buf[TEXT_FILE_OFFSET + bike_va : TEXT_FILE_OFFSET + 0x4ffd4] = b"\x00" * (0x4ffd4 - bike_va)
    buf[TEXT_FILE_OFFSET + bike_va : TEXT_FILE_OFFSET + bike_va + len(bike_code)] = bike_code

    # 3. Patch hook call sites (all already have R_MIPS_26 relocations in .rel.text!)
    # 0x3593c: jal 0x351e4 -> jal cust_va
    orig_3593c = struct.unpack_from("<I", buf, TEXT_FILE_OFFSET + 0x3593c)[0]
    assert orig_3593c == (0x0c000000 | (0x351e4 >> 2)), f"Unexpected insn at 0x3593c: {orig_3593c:#x}"
    struct.pack_into("<I", buf, TEXT_FILE_OFFSET + 0x3593c, 0x0c000000 | (cust_va >> 2))

    # Hook all 3 Player-1 InitPlayerCar call sites (Normal start, Retry, Menu start):
    for site in (0x1a0d0, 0x1a2a8, 0x1b010):
        orig_ins = struct.unpack_from("<I", buf, TEXT_FILE_OFFSET + site)[0]
        assert orig_ins == (0x0c000000 | (0x18dfc >> 2)), f"Unexpected insn at {site:#x}: {orig_ins:#x}"
        struct.pack_into("<I", buf, TEXT_FILE_OFFSET + site, 0x0c000000 | (start_va >> 2))

    # Hook Player-1 pad mapper call site (0x4d160: jal 0x4c9b0 -> jal ctrl_va)
    orig_4d160 = struct.unpack_from("<I", buf, TEXT_FILE_OFFSET + 0x4d160)[0]
    assert orig_4d160 == (0x0c000000 | (0x4c9b0 >> 2)), f"Unexpected insn at 0x4d160: {orig_4d160:#x}"
    struct.pack_into("<I", buf, TEXT_FILE_OFFSET + 0x4d160, 0x0c000000 | (ctrl_va >> 2))

    # 4. Update .rel.text in-place per contiguous range (preserves strict HI16->LO16 adjacency!)
    replace_relocs_in_ranges(
        buf,
        dead_ranges=[(CAVE1_START, CAVE1_END)],
        new_relocs=cust_relocs,
    )
    replace_relocs_in_ranges(
        buf,
        dead_ranges=[(CAVE2_START, CAVE2_END)],
        new_relocs=start_relocs + ctrl_relocs,
    )
    replace_relocs_in_ranges(
        buf,
        dead_ranges=[(bike_va, 0x4ffd4)],
        new_relocs=bike_relocs,
    )

    # 5. Truly Generous Real-Taxi Time Rewards (stress-free random exploration!)
    # 5a. Initial run time (0xe65b0): default Arcade Rules 50s -> 110s (+60s..+80s across tiers!)
    orig_init_time = struct.unpack_from("<6i", buf, TEXT_FILE_OFFSET + 0xe65b0)
    assert orig_init_time == (70, 65, 60, 55, 50, 45), f"Unexpected init time: {orig_init_time}"
    struct.pack_into("<6i", buf, TEXT_FILE_OFFSET + 0xe65b0, 150, 140, 130, 120, 110, 100)

    # 5b. Base pickup time (0xecee8): +360 frames (+6.0s) across all 6 difficulties
    orig_base_pickup = struct.unpack_from("<6i", buf, TEXT_FILE_OFFSET + 0xecee8)
    assert orig_base_pickup == (210, 180, 90, 0, -90, -180), f"Unexpected base pickup: {orig_base_pickup}"
    struct.pack_into("<6i", buf, TEXT_FILE_OFFSET + 0xecee8, 570, 540, 450, 360, 270, 180)

    # 5c. Pickup distance-to-time multiplier (0x3285c..0x32860): 0.11f -> 0.22f (2.0x!)
    ins_hi, ins_lo = struct.unpack_from("<II", buf, TEXT_FILE_OFFSET + 0x3285c)
    assert ins_hi == 0x3c043de1 and ins_lo == 0x348447ae, f"Unexpected dist mult: {ins_hi:#x} {ins_lo:#x}"
    struct.pack_into("<II", buf, TEXT_FILE_OFFSET + 0x3285c, 0x3c043e61, 0x348447ae)

    # 5d. Dropoff bonuses: Normal +2s (0x78) -> +8s (0x1e0), Speedy +5s (0x12c) -> +15s (0x384)
    ins_norm = struct.unpack_from("<I", buf, TEXT_FILE_OFFSET + 0x32bb0)[0]
    ins_fast = struct.unpack_from("<I", buf, TEXT_FILE_OFFSET + 0x32be0)[0]
    assert ins_norm == 0x24a50078 and ins_fast == 0x24a5012c, f"Unexpected dropoff bonus: {ins_norm:#x} {ins_fast:#x}"
    struct.pack_into("<I", buf, TEXT_FILE_OFFSET + 0x32bb0, 0x24a501e0)
    struct.pack_into("<I", buf, TEXT_FILE_OFFSET + 0x32be0, 0x24a50384)

    # 5e. Flat 1.0x late-run time decay curve (0xeceb8) — no late-run starvation!
    new_decay = (1.0,) * 11
    struct.pack_into("<11f", buf, TEXT_FILE_OFFSET + 0xeceb8, *new_decay)

    # 6. Fix vanilla Sega typo in Arcade spawn table entry #52 (seg0+0x1470ac, target_idx=64):
    #    X was 114384.8f (100k units out in the void) instead of 14384.8f (near cust #64 at X=14111.2).
    bad_x = struct.unpack_from("<f", buf, TEXT_FILE_OFFSET + 0x1470b0)[0]
    assert abs(bad_x - 114384.8) < 1.0, f"Unexpected spawn #52 X: {bad_x}"
    struct.pack_into("<f", buf, TEXT_FILE_OFFSET + 0x1470b0, 14384.8)
    print(f"  [OK] Fixed Arcade spawn #52 void-spawn typo: X {bad_x:.1f} -> 14384.8")

    out_path.write_bytes(buf)
    print(f"  [OK] Wrote patched CT1.PRX -> {out_path} ({len(buf)} bytes, unchanged size)")


def main():
    work_dir = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("work")
    patch_ct1(work_dir / "CT1.PRX", work_dir / "CT1_mod.PRX")


if __name__ == "__main__":
    main()
